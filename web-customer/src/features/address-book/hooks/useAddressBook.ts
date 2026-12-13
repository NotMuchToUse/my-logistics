import { zodResolver } from "@hookform/resolvers/zod";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { useCustomerAuthStore } from "@/core/stores/useCustomerAuthStore";
import {
  AddressBookApiError,
  createAddressBookApi,
  getAddressBookProvinces,
  getAddressBookWards,
  type AddressBookCatalogs,
  type AddressBookRecord,
} from "../api/address-book.api";
import { createAddressBookSchema } from "../schemas/address-book.schema";
import type {
  AddressBookFormInputValues,
  AddressBookFormMode,
  AddressBookFormValues,
  AddressBookProvince,
  AddressBookTypeFilter,
  AddressBookWard,
} from "../types/address-book.types";

/* -------------------------------------------------------------------------- */
/* Constants & Helpers                                                        */
/* -------------------------------------------------------------------------- */

const EMPTY_FORM_VALUES: AddressBookFormInputValues = {
  label: "",
  contact_name: "",
  phone: "",
  address_type: "",
  province_id: "",
  ward_id: "",
  address_line: "",
  is_default: false,
};

const EMPTY_PROVINCES: AddressBookProvince[] = [];
const EMPTY_WARDS: AddressBookWard[] = [];
const EMPTY_ADDRESSES: AddressBookRecord[] = [];

const DEFAULT_ADDRESS_NOTICE =
  "Có thể thay đổi địa chỉ mặc định khi tạo hoặc chỉnh sửa địa chỉ.";

const EDITABLE_FIELDS: ReadonlyArray<keyof AddressBookFormInputValues> = [
  "label",
  "contact_name",
  "phone",
  "address_type",
  "province_id",
  "ward_id",
  "address_line",
  "is_default",
];

function getSessionKey(
  isAuthenticated: boolean,
  userPublicId: string | null,
  customerPublicId: string | null,
): string | null {
  return isAuthenticated && userPublicId
    ? JSON.stringify([userPublicId, customerPublicId])
    : null;
}

function isApiErrorPayload(
  value: unknown,
): value is {
  error: { message: string; details?: Record<string, string[]> };
} {
  return (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "object" &&
    value.error !== null &&
    "message" in value.error &&
    typeof value.error.message === "string"
  );
}

function parseErrorInfo(
  error: unknown,
  fallback: string,
): { message: string; fieldErrors: Record<string, string[]> } {
  if (error instanceof AddressBookApiError) {
    return {
      message: error.message,
      fieldErrors: error.fieldErrors ?? {},
    };
  }

  if (isApiErrorPayload(error)) {
    return {
      message: error.error.message,
      fieldErrors: error.error.details ?? {},
    };
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "response" in error &&
    typeof error.response === "object" &&
    error.response !== null &&
    "data" in error.response &&
    isApiErrorPayload(error.response.data)
  ) {
    return {
      message: error.response.data.error.message,
      fieldErrors: error.response.data.error.details ?? {},
    };
  }

  if (error instanceof Error && error.message.trim().length > 0) {
    return { message: error.message, fieldErrors: {} };
  }

  return { message: fallback, fieldErrors: {} };
}

function isEditableField(
  field: string,
): field is keyof AddressBookFormInputValues {
  return (EDITABLE_FIELDS as readonly string[]).includes(field);
}

/* -------------------------------------------------------------------------- */
/* Hook                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Manages customer address book CRUD, 2-level geography lookup (province -> ward),
 * filtering, dialog state, and inline form validation.
 */
export function useAddressBook() {
  const isAuthenticated = useCustomerAuthStore(
    (state) => state.isAuthenticated,
  );
  const userPublicId = useCustomerAuthStore(
    (state) => state.user?.public_id ?? null,
  );
  const customerPublicId = useCustomerAuthStore(
    (state) => state.customer?.public_id ?? null,
  );
  const sessionKey = getSessionKey(
    isAuthenticated,
    userPublicId,
    customerPublicId,
  );

  const api = useMemo(() => createAddressBookApi(), []);

  const [addresses, setAddresses] =
    useState<AddressBookRecord[]>(EMPTY_ADDRESSES);
  const [addressTypeFilter, setAddressTypeFilter] =
    useState<AddressBookTypeFilter>("all");
  const [provinces, setProvinces] =
    useState<AddressBookProvince[]>(EMPTY_PROVINCES);
  const [wards, setWards] = useState<AddressBookWard[]>(EMPTY_WARDS);
  const [loadedWardProvinceId, setLoadedWardProvinceId] = useState<
    string | null
  >(null);

  const [isLoadingAddresses, setIsLoadingAddresses] = useState(false);
  const [isLoadingCatalogs, setIsLoadingCatalogs] = useState(false);
  const [isLoadingWards, setIsLoadingWards] = useState(false);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [isDeletingAddress, setIsDeletingAddress] = useState(false);

  const [listError, setListError] = useState<string | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [geographyError, setGeographyError] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<AddressBookFormMode>({
    mode: "create",
  });
  const [editingAddress, setEditingAddress] =
    useState<AddressBookRecord | null>(null);
  const [pendingDeleteAddress, setPendingDeleteAddress] =
    useState<AddressBookRecord | null>(null);

  const listRequestIdRef = useRef(0);
  const catalogRequestIdRef = useRef(0);
  const wardRequestIdRef = useRef(0);
  const saveLockRef = useRef(false);
  const deleteLockRef = useRef(false);

  const schema = useMemo(
    () => createAddressBookSchema(formMode, provinces, wards),
    [formMode, provinces, wards],
  );

  const form = useForm<
    AddressBookFormInputValues,
    unknown,
    AddressBookFormValues
  >({
    resolver: zodResolver(schema),
    defaultValues: EMPTY_FORM_VALUES,
  });

  const selectedProvinceId = useWatch({
    control: form.control,
    name: "province_id",
  });
  const selectedWardId = useWatch({
    control: form.control,
    name: "ward_id",
  });

  const loadAddresses = useCallback(async (): Promise<void> => {
    if (!sessionKey) {
      setAddresses(EMPTY_ADDRESSES);
      setListError(null);
      return;
    }

    const requestId = ++listRequestIdRef.current;
    setIsLoadingAddresses(true);
    setListError(null);

    try {
      const result = await api.getAddresses();
      if (requestId !== listRequestIdRef.current) {
        return;
      }
      setAddresses(result.data);
    } catch (error: unknown) {
      if (requestId !== listRequestIdRef.current) {
        return;
      }
      const parsed = parseErrorInfo(
        error,
        "Không thể tải danh sách địa chỉ. Vui lòng thử lại.",
      );
      setListError(parsed.message);
    } finally {
      if (requestId === listRequestIdRef.current) {
        setIsLoadingAddresses(false);
      }
    }
  }, [api, sessionKey]);

  const loadProvinces = useCallback(
    async (forceReload = false): Promise<void> => {
      if (!sessionKey) {
        setProvinces(EMPTY_PROVINCES);
        setCatalogError(null);
        return;
      }

      const requestId = ++catalogRequestIdRef.current;
      setIsLoadingCatalogs(true);
      setCatalogError(null);

      try {
        const result = await getAddressBookProvinces(forceReload);
        if (requestId !== catalogRequestIdRef.current) {
          return;
        }
        setProvinces(result.data);
      } catch (error: unknown) {
        if (requestId !== catalogRequestIdRef.current) {
          return;
        }
        const parsed = parseErrorInfo(
          error,
          "Không thể tải danh mục Tỉnh/Thành phố. Vui lòng thử lại.",
        );
        setCatalogError(parsed.message);
      } finally {
        if (requestId === catalogRequestIdRef.current) {
          setIsLoadingCatalogs(false);
        }
      }
    },
    [sessionKey],
  );

  const loadWardsForProvince = useCallback(
    async (provinceId: string, forceReload = false): Promise<void> => {
      const normalizedId = provinceId.trim();
      const requestId = ++wardRequestIdRef.current;

      if (!normalizedId) {
        setWards(EMPTY_WARDS);
        setLoadedWardProvinceId(null);
        setIsLoadingWards(false);
        setGeographyError(null);
        return;
      }

      setIsLoadingWards(true);
      setGeographyError(null);

      try {
        const result = await getAddressBookWards(normalizedId, forceReload);
        if (requestId !== wardRequestIdRef.current) {
          return;
        }
        setWards(result.data);
        setLoadedWardProvinceId(normalizedId);
      } catch (error: unknown) {
        if (requestId !== wardRequestIdRef.current) {
          return;
        }
        setWards(EMPTY_WARDS);
        setLoadedWardProvinceId(null);
        const parsed = parseErrorInfo(
          error,
          "Không thể tải danh sách Phường/Xã cho Tỉnh/Thành phố đã chọn.",
        );
        setGeographyError(parsed.message);
      } finally {
        if (requestId === wardRequestIdRef.current) {
          setIsLoadingWards(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (!sessionKey) {
      setAddresses(EMPTY_ADDRESSES);
      setProvinces(EMPTY_PROVINCES);
      setWards(EMPTY_WARDS);
      setLoadedWardProvinceId(null);
      setIsFormOpen(false);
      setEditingAddress(null);
      setPendingDeleteAddress(null);
      return;
    }

    void loadAddresses();
    void loadProvinces(false);
  }, [sessionKey, loadAddresses, loadProvinces]);

  const reloadAddresses = useCallback(async (): Promise<void> => {
    await loadAddresses();
  }, [loadAddresses]);

  const reloadCatalogs = useCallback(async (): Promise<void> => {
    await loadProvinces(true);
    const currentProvinceId = form.getValues("province_id");
    if (currentProvinceId) {
      await loadWardsForProvince(currentProvinceId, true);
    }
  }, [form, loadProvinces, loadWardsForProvince]);

  const openAddForm = useCallback((): void => {
    wardRequestIdRef.current += 1;
    setFormMode({ mode: "create" });
    setEditingAddress(null);
    setOperationError(null);
    setGeographyError(null);
    setWards(EMPTY_WARDS);
    setLoadedWardProvinceId(null);
    setIsLoadingWards(false);
    form.reset(EMPTY_FORM_VALUES);
    setIsFormOpen(true);

    if (provinces.length === 0 && !isLoadingCatalogs) {
      void loadProvinces(false);
    }
  }, [form, isLoadingCatalogs, loadProvinces, provinces.length]);

  const openEditForm = useCallback(
    (addressId: string): void => {
      const target = addresses.find((item) => item.public_id === addressId);
      if (!target) {
        toast.error("Không tìm thấy địa chỉ cần chỉnh sửa.");
        return;
      }

      const nextProvinceId = String(target.province_id);
      const nextWardId = String(target.ward_id);

      setFormMode({ mode: "edit", public_id: target.public_id });
      setEditingAddress(target);
      setOperationError(null);
      setGeographyError(null);
      form.reset({
        label: target.label,
        contact_name: target.contact_name,
        phone: "",
        address_type: target.address_type,
        province_id: nextProvinceId,
        ward_id: nextWardId,
        address_line: target.address_line,
        is_default: target.is_default,
      });
      setIsFormOpen(true);

      if (provinces.length === 0 && !isLoadingCatalogs) {
        void loadProvinces(false);
      }
      void loadWardsForProvince(nextProvinceId, false);
    },
    [addresses, form, isLoadingCatalogs, loadProvinces, loadWardsForProvince, provinces.length],
  );

  const closeForm = useCallback((): void => {
    if (saveLockRef.current) {
      return;
    }
    wardRequestIdRef.current += 1;
    setIsFormOpen(false);
    setEditingAddress(null);
    setOperationError(null);
    setGeographyError(null);
    setIsLoadingWards(false);
  }, []);

  const handleProvinceChange = useCallback(
    (provinceId: string): void => {
      form.setValue("province_id", provinceId, {
        shouldDirty: true,
        shouldTouch: true,
        shouldValidate: false,
      });
      form.setValue("ward_id", "", {
        shouldDirty: true,
        shouldTouch: false,
        shouldValidate: false,
      });
      form.clearErrors(["province_id", "ward_id"]);
      setOperationError(null);
      setWards(EMPTY_WARDS);
      setLoadedWardProvinceId(null);
      void loadWardsForProvince(provinceId, false);
    },
    [form, loadWardsForProvince],
  );

  const handleWardChange = useCallback(
    (wardId: string): void => {
      form.setValue("ward_id", wardId, {
        shouldDirty: true,
        shouldTouch: true,
        shouldValidate: false,
      });
      form.clearErrors("ward_id");
      setOperationError(null);
    },
    [form],
  );

  const submitForm = form.handleSubmit(async (values) => {
    if (saveLockRef.current || !sessionKey) {
      return;
    }

    saveLockRef.current = true;
    setIsSavingAddress(true);
    setOperationError(null);

    try {
      if (formMode.mode === "create") {
        await api.createAddress(values);
        toast.success("Đã thêm địa chỉ mới.");
      } else {
        await api.updateAddress(formMode.public_id, values);
        toast.success("Đã cập nhật địa chỉ.");
      }

      saveLockRef.current = false;
      setIsSavingAddress(false);
      setIsFormOpen(false);
      setEditingAddress(null);
      await loadAddresses();
    } catch (error: unknown) {
      const parsed = parseErrorInfo(
        error,
        "Không thể lưu địa chỉ. Vui lòng kiểm tra lại thông tin.",
      );
      for (const [field, messages] of Object.entries(parsed.fieldErrors)) {
        const message = messages[0];
        if (message && isEditableField(field)) {
          form.setError(field, { type: "server", message });
        }
      }
      setOperationError(parsed.message);
    } finally {
      saveLockRef.current = false;
      setIsSavingAddress(false);
    }
  });

  const requestDeleteAddress = useCallback(
    (addressId: string): void => {
      const target = addresses.find((item) => item.public_id === addressId);
      if (!target || target.is_default) {
        return;
      }
      setPendingDeleteAddress(target);
    },
    [addresses],
  );

  const cancelDeleteAddress = useCallback((): void => {
    if (deleteLockRef.current) {
      return;
    }
    setPendingDeleteAddress(null);
  }, []);

  const confirmDeleteAddress = useCallback(async (): Promise<void> => {
    if (!pendingDeleteAddress || deleteLockRef.current) {
      return;
    }

    deleteLockRef.current = true;
    setIsDeletingAddress(true);
    setListError(null);

    try {
      await api.deleteAddress(pendingDeleteAddress.public_id);
      toast.success("Đã xóa địa chỉ.");
      setPendingDeleteAddress(null);
      await loadAddresses();
    } catch (error: unknown) {
      const parsed = parseErrorInfo(
        error,
        "Không thể xóa địa chỉ. Vui lòng thử lại.",
      );
      toast.error(parsed.message);
    } finally {
      deleteLockRef.current = false;
      setIsDeletingAddress(false);
    }
  }, [api, loadAddresses, pendingDeleteAddress]);

  const filteredAddresses = useMemo(() => {
    if (addressTypeFilter === "all") {
      return addresses;
    }
    if (addressTypeFilter === "sender") {
      return addresses.filter(
        (item) =>
          item.address_type === "sender" || item.address_type === "both",
      );
    }
    if (addressTypeFilter === "receiver") {
      return addresses.filter(
        (item) =>
          item.address_type === "receiver" || item.address_type === "both",
      );
    }
    return addresses.filter((item) => item.address_type === addressTypeFilter);
  }, [addressTypeFilter, addresses]);

  const geographyCatalogs = useMemo<AddressBookCatalogs | null>(
    () => (sessionKey ? { provinces } : null),
    [provinces, sessionKey],
  );

  const isEditingGeographyUnavailable =
    formMode.mode === "edit" &&
    editingAddress !== null &&
    !isLoadingCatalogs &&
    provinces.length > 0 &&
    !isLoadingWards &&
    loadedWardProvinceId === selectedProvinceId &&
    (!provinces.some(
      (province) =>
        String(province.id) === selectedProvinceId && province.is_active === 1,
    ) ||
      !wards.some(
        (ward) =>
          String(ward.id) === selectedWardId &&
          String(ward.province_id) === selectedProvinceId &&
          ward.is_active === 1,
      ));

  const isAddressListEmpty =
    Boolean(sessionKey) &&
    !isLoadingAddresses &&
    listError === null &&
    addresses.length === 0;

  const isCatalogEmpty =
    Boolean(sessionKey) &&
    !isLoadingCatalogs &&
    catalogError === null &&
    provinces.length === 0;

  const hasNoFilteredAddresses =
    addresses.length > 0 && filteredAddresses.length === 0;

  const canOpenForm = Boolean(sessionKey);

  return {
    addresses,
    filteredAddresses,
    addressTypeFilter,
    setAddressTypeFilter,
    provinces,
    wards,
    geographyCatalogs,
    form,
    formMode,
    editingAddress,
    phoneMasked: editingAddress?.phone_masked ?? null,
    isFormOpen,
    isDeleteDialogOpen: pendingDeleteAddress !== null,
    pendingDeleteAddress,
    isLoadingAddresses,
    isLoadingCatalogs,
    isLoadingWards,
    isSavingAddress,
    isDeletingAddress,
    isLoading: isLoadingAddresses || isLoadingCatalogs,
    listError,
    catalogError,
    geographyError,
    operationError,
    isBackendUnavailable: false,
    isAddressListEmpty,
    isCatalogEmpty,
    hasNoFilteredAddresses,
    isEditingGeographyUnavailable,
    capabilities: {
      canCreateAddress: canOpenForm,
      canEditAddress: canOpenForm,
      canDeleteAddress: (address: AddressBookRecord) =>
        canOpenForm && !address.is_default,
      canChangeAddressType: (address: AddressBookRecord) =>
        canOpenForm && !address.is_default,
      defaultAddressNotice: DEFAULT_ADDRESS_NOTICE,
    },
    reloadAddresses,
    reloadCatalogs,
    openAddForm,
    openEditForm,
    closeForm,
    handleProvinceChange,
    handleWardChange,
    submitForm,
    requestDeleteAddress,
    cancelDeleteAddress,
    confirmDeleteAddress,
  };
}
