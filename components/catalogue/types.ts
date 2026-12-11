export interface ItemDTO {
  id: string; name: string; category: string; serial: string;
  valuePaise: number; dayRatePaise: number;
  depositType: "FIXED" | "PERCENT_OF_VALUE"; depositAmount: number;
  components: string[]; photos: string[]; status: "AVAILABLE" | "UNDER_REPAIR" | "RETIRED";
}
export type PhotoUrls = Record<string, string>;
