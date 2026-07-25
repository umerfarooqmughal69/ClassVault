// ============ Core Types ============

export interface Profile {
  id: string;
  username: string;
  display_name?: string;
  role: string;
  pending_role?: string;  // For role change requests
  email?: string;
  password_set: boolean;
  auth_user_id?: string;
  permissions: string[];
  status?: 'active' | 'suspended' | 'removed';
  suspended_until?: string;
  suspension_reason?: string;
  created_at?: string;
  updated_at?: string;
}

export interface Message {
  id: string;
  sender_id: string;
  sender_username?: string;
  sender_anonymous?: boolean;
  recipient_id?: string | null;
  content: string;
  file_url?: string;
  file_name?: string;
  file_type?: string;
  file_size?: number;
  is_read: boolean;
  parent_id?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Report {
  id: string;
  reporter_id: string;
  reporter_username: string;
  message_id: string;
  message_content: string;
  message_sender_username: string;
  message_sender_anonymous: boolean;
  message_file_name?: string;
  reason: string;
  details?: string;
  status: 'open' | 'resolved' | 'dismissed';
  created_by?: string;
  student_id?: string;
  title?: string;
  description?: string;
  grade?: string;
  file_url?: string;
  created_at?: string;
  updated_at?: string;
}

export interface Warning {
  id: string;
  student_id: string;
  created_by: string;
  title: string;
  description?: string;
  type: string;
  is_resolved: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface UsernameRequest {
  id: string;
  requested_by: string;
  current_username?: string;
  requested_username: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_note?: string;
  reason?: string;
  reviewed_by?: string;
  reviewed_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface AppSettings {
  [key: string]: any;
}

export interface AppSetting {
  key: string;
  value: any;
  updated_at?: string;
}

export interface Session {
  user: {
    id: string;
    username: string;
    displayName: string;
    role: UserRole;
    email: string;
    permissions: string[];
  };
  token: string;
  profile?: Profile;
  isAdmin?: boolean;
  isOwner?: boolean;
  isSuperOwner?: boolean;
  impersonatingFrom?: Profile;
}

export type UserRole = 'admin' | 'teacher' | 'student' | 'parent' | 'owner' | 'super_owner';

// ============ Admin Types ============

export interface AdminActivityLog {
  id: string;
  admin_id: string;
  admin_username: string;
  action: string;
  details: string;
  created_at: string;
}

export interface AdminPermission {
  id: string;
  admin_id: string;
  permission_key: string;
  allowed: boolean;
  granted_at: string;
}

// ============ Permission Keys ============

export type PermissionKey = 
  | "create_students"
  | "edit_students"
  | "suspend_students"
  | "unsuspend_students"
  | "remove_students"
  | "send_warnings"
  | "view_broadcasts"
  | "view_direct_messages"
  | "delete_messages"
  | "handle_reports"
  | "resolve_reports"
  | "approve_username_requests"
  | "reject_username_requests"
  | "view_anonymous_identities"
  | "manage_feature_toggles"
  | "view_analytics"
  | "export_data"
  | "create_admins";

// ============ Constants ============

export const ALL_PERMISSION_KEYS: PermissionKey[] = [
  "create_students",
  "edit_students",
  "suspend_students",
  "unsuspend_students",
  "remove_students",
  "send_warnings",
  "view_broadcasts",
  "view_direct_messages",
  "delete_messages",
  "handle_reports",
  "resolve_reports",
  "approve_username_requests",
  "reject_username_requests",
  "view_anonymous_identities",
  "manage_feature_toggles",
  "view_analytics",
  "export_data",
  "create_admins"
];

export type AppRole = 'admin' | 'teacher' | 'student' | 'parent' | 'owner' | 'super_owner';
