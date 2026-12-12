export interface Business {
  id: string;
  name: string;
  website_url: string;
  industry?: string;
  size?: string;
  contact_email: string;
  contact_phone?: string;
  created_at: string;
}

export interface AccessibilityAudit {
  id: string;
  business_id: string;
  url_scanned: string;
  lighthouse_score?: number;
  performance_score?: number;
  accessibility_score?: number;
  best_practices_score?: number;
  seo_score?: number;
  screenshot_url?: string;
  audit_data?: Record<string, unknown>;
  device_type: 'mobile' | 'desktop';
  audit_session_id?: string;
  created_at: string;
}

export interface Violation {
  id: string;
  audit_id: string;
  wcag_guideline: string;
  severity: 'critical' | 'serious' | 'moderate' | 'minor';
  title: string;
  description?: string;
  affected_selector?: string;
  remediation_steps?: string[];
  compliance_level?: 'A' | 'AA' | 'AAA';
  element_screenshot_url?: string;
  impact?: string;
  created_at: string;
}

export interface DemandLetter {
  id: string;
  business_id?: string;
  user_id?: string;
  file_name: string;
  file_size?: number;
  upload_date: string;
  plaintiff_name?: string;
  attorney_name?: string;
  attorney_firm?: string;
  response_deadline?: string;
  violations_cited?: Record<string, unknown>;
  settlement_amount?: number;
  extracted_text?: string;
  analysis_summary?: string;
  risk_level?: 'low' | 'medium' | 'high' | 'critical';
  status?: 'pending' | 'reviewed' | 'responded' | 'resolved';
  confidence_scores?: Record<string, number>;
  processing_status?: 'queued' | 'processing' | 'completed' | 'failed';
  ai_model_version?: string;
  extracted_entities?: Record<string, unknown>;
  file_storage_path?: string;
  anonymous_session_id?: string;
  created_at: string;
}

export interface ActionItem {
  id: string;
  business_id: string;
  related_audit_id?: string;
  related_letter_id?: string;
  title: string;
  description?: string;
  priority?: 'low' | 'medium' | 'high' | 'critical';
  status?: 'pending' | 'in_progress' | 'completed';
  due_date?: string;
  completed_at?: string;
  created_at: string;
}

export type ListingCategory =
  | 'ada_attorney'
  | 'accessibility_auditor'
  | 'remediation_developer'
  | 'accessibility_consultant';

export type CredentialKind = 'bar' | 'iaap_cpacc' | 'iaap_was' | 'iaap_cpwa' | 'portfolio' | 'other';

/** A credential on a listing. The public directory returns only ones an admin verified. */
export interface ListingCredential {
  kind: CredentialKind;
  /** Bar number, certificant name, or what the portfolio shows. */
  identifier: string;
  /** Two-letter state, required for a bar admission. */
  jurisdiction?: string;
  url?: string;
  verified_at?: string;
}

/** An approved listing as `list_professional_listings` returns it. */
export interface ProfessionalResource {
  id: string;
  category: ListingCategory;
  name: string;
  organization: string | null;
  description: string;
  website: string;
  contact_email: string | null;
  phone: string | null;
  location: string | null;
  service_states: string[];
  remote: boolean;
  services: string[];
  languages: string[];
  pricing_note: string | null;
  pro_bono: boolean;
  credentials: ListingCredential[];
  approved_at: string;
}

export interface CustomChecklist {
  id: string;
  title: string;
  description?: string;
  created_at: string;
  updated_at: string;
}

export interface CustomChecklistItem {
  id: string;
  checklist_id: string;
  title: string;
  description?: string;
  priority: 'high' | 'medium' | 'low';
  due_date?: string;
  assigned_to?: string;
  compliance_standards?: string[];
  notes?: string;
  completed: boolean;
  order_index: number;
}
