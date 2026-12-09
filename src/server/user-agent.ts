import { brand } from "@/config/brand";

/**
 * Identifying User-Agent for calls to free public APIs (Overpass, MET Norway), whose
 * terms ask for an application name and a contact.
 */
export const IDENTIFYING_USER_AGENT = `${brand.name}/1.0 (+https://${brand.domains.primary}; ${brand.supportEmail})`;
