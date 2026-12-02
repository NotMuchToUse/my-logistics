export type AddressType = "sender" | "receiver" | "both";

export type AddressBookActiveFlag = 0 | 1;

export type AddressBookSelectId = string;

export interface AddressBookProvince {
  id: number;
  code: string;
  name: string;
  region: string;
  is_active: AddressBookActiveFlag;
}

export interface AddressBookDistrict {
  id: number;
  province_id: number;
  code: string;
  name: string;
  is_remote_area: AddressBookActiveFlag;
  is_active: AddressBookActiveFlag;
}

export interface AddressBookWard {
  id: number;
  district_id: number;
  code: string;
  name: string;
  is_active: AddressBookActiveFlag;
}

export interface AddressBookFormValues {
  label: string;
  contact_name: string;
  phone: string;
  address_type: AddressType;
  province_id: AddressBookSelectId;
  district_id: AddressBookSelectId;
  ward_id: AddressBookSelectId;
  address_line: string;
  is_default: boolean;
}

// Empty address_type represents an untouched Select in the UI only.
export type AddressBookFormInputValues = Omit<
  AddressBookFormValues,
  "address_type"
> & {
  address_type: AddressType | "";
};

export type AddressBookFormMode =
  | { mode: "create" }
  | { mode: "edit"; public_id: string };

export type AddressBookTypeFilter = AddressType | "all";

export type AddressBookDataSource = "api";
