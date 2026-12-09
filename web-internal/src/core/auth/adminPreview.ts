export interface AdminPreviewInput {
  isDevelopment: boolean;
  isMock: boolean;
  isAuthenticated: boolean;
  roles: readonly string[];
}

export function isAdminPreviewEnabled(_input: AdminPreviewInput): boolean {
  return false;
}