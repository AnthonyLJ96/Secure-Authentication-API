export interface MenuItem {
  name: string;
  path: string;
  permissions: string[];
  icon: string;
}

export type MenuConfig = MenuItem[];
