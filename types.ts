
export enum ReportType {
  INDIVIDUAL = 'Individu',
  GROUP = 'Kelompok'
}

export enum ReportStatus {
  DRAFT = 'Draf',
  SUBMITTED = 'Terkirim',
  REVISION = 'Revisi',
  VALIDATED = 'Tervalidasi'
}

export interface JournalEntry {
  id: string;
  type: ReportType;
  date: string;
  title: string;
  content: string;
  status: ReportStatus;
  images: string[];
  group_id: string;
  author_name?: string;
  author_nim?: string;
  bidang?: string;
  start_time?: string;
  end_time?: string;
  duration?: string;
  dpl_notes?: string;
  signature?: string;
  ai_reflection?: string;
}

export interface Member {
  id: string;
  name: string;
  nim: string;
  role: string;
  group_id: string;
}

export interface BrandingConfig {
  siteName: string;
  campusName: string;
  groupInfo: string;
  logo: string | null;
  favicon: string | null;
  background: string | null;
  primaryColor: string;
}

export interface GroupProfile {
  id: string;
  name: string;
  programFocus: string;
  village: string;
  subDistrict: string;
  district: string;
  villageHead: string;
  dplName: string;
  dplNuptk: string;
  dplProdi: string;
  members: Member[];
}
