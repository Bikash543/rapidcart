export const addressLabels = ["Home", "Work", "Other"] as const;
export const maxAddresses = 8;

export type AddressLabel = typeof addressLabels[number];
export type SavedAddress = {
  id: string;
  label: AddressLabel;
  name: string;
  address: string;
  isDefault: boolean;
};

export type AddressBookData = { addresses: SavedAddress[]; version: number };
export type AddressChange =
  | ({ action: "add" | "edit"; id?: string } & Omit<SavedAddress, "id">)
  | { action: "delete" | "default"; id: string };
