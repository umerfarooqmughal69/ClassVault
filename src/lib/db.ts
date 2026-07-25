import { supabase, usernameToEmail, emailToUsername } from './supabase';

// Keep Supabase connection warm - prevents cold start delays
// Pings every 4 minutes (Supabase idles after 5 minutes)
setInterval(async () => {
  try {
    await supabase.from('profiles').select('id').limit(1);
  } catch {}
}, 240000);
import type { 
  Profile, 
  Message, 
  Report, 
  Warning, 
  UsernameRequest, 
  AppSettings,
  Session,
  UserRole
} from '../types/db';

// Helper to handle Supabase errors
function handleError(error: any): never {
  console.error('Database error:', error);
  throw new Error(error.message || 'Database operation failed');
}

// Helper to get profile from session
// Simple profile cache to avoid repeated DB calls
let _profileCache: Profile | null = null;
let _profileCacheTime = 0;

async function getProfileFromSession(): Promise<Profile | null> {
  // Return cached profile if less than 30 seconds old
  if (_profileCache && Date.now() - _profileCacheTime < 300000) {
    return _profileCache;
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('auth_user_id', user.id)
    .single();
  
  if (error) return null;
  return data as Profile;
}

// ============ Session Management ============

export async function getSession(): Promise<Session | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  
  const profile = await getProfileFromSession();
  if (!profile) return null;
  
  return {
    user: {
      id: profile.id,
      username: profile.username,
      displayName: profile.display_name || profile.username,
      role: profile.role as UserRole,
      email: profile.email || session.user.email || '',
      permissions: profile.permissions || []
    },
    token: session.access_token,
    profile,
    isAdmin: ['admin','owner','super_owner'].includes(profile.role),
    isOwner: ['owner','super_owner'].includes(profile.role),
    isSuperOwner: profile.role === 'super_owner'
  };
}

export function onAuthStateChange(callback: (session: Session | null) => void): () => void {
  const { data: { subscription } } = supabase.auth.onAuthStateChange(
    async (event, session) => {
      if (session) {
        const profile = await getProfileFromSession();
        if (profile) {
          callback({
            user: {
              id: profile.id,
              username: profile.username,
              displayName: profile.display_name || profile.username,
              role: profile.role as UserRole,
              email: profile.email || session.user.email || '',
              permissions: profile.permissions || []
            },
            token: session.access_token,
            profile,
            isAdmin: ['admin','owner','super_owner'].includes(profile.role),
            isOwner: ['owner','super_owner'].includes(profile.role),
            isSuperOwner: profile.role === 'super_owner'
          });
        } else {
          callback(null);
        }
      } else {
        callback(null);
      }
    }
  );
  
  return () => subscription.unsubscribe();
}

// ============ Authentication ============

export async function login(username: string, password: string): Promise<Session> {
  const email = usernameToEmail(username);
  
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password
  });
  
  if (error) handleError(error);
  
  const profile = await getProfileFromSession();
  if (!profile) throw new Error('Profile not found');
  
  return {
    user: {
      id: profile.id,
      username: profile.username,
      displayName: profile.display_name || profile.username,
      role: profile.role as UserRole,
      email: profile.email || data.user.email || '',
      permissions: profile.permissions || []
    },
    token: data.session.access_token,
    profile,
    isAdmin: ['admin','owner','super_owner'].includes(profile.role),
    isOwner: ['owner','super_owner'].includes(profile.role),
    isSuperOwner: profile.role === 'super_owner'
  };
}

export async function claimAccount(username: string, password: string): Promise<Session> {
  // First, find the profile
  const { data: profiles, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('username', username)
    .eq('password_set', false);
  
  if (profileError) handleError(profileError);
  if (!profiles || profiles.length === 0) {
    throw new Error('Username not found or already claimed');
  }
  
  const profile = profiles[0];
  const email = usernameToEmail(username);
  
  // Create auth user
  const { data: authData, error: authError } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        username: profile.username,
        display_name: profile.display_name,
        role: profile.role
      }
    }
  });
  
  if (authError) handleError(authError);
  if (!authData.user) throw new Error('Failed to create user');
  
  // Update profile with auth_user_id and password_set
  const { error: updateError } = await supabase
    .from('profiles')
    .update({
      auth_user_id: authData.user.id,
      password_set: true,
      email: email
    })
    .eq('id', profile.id);
  
  if (updateError) handleError(updateError);
  
  // Login the user
  const session = await login(username, password);
  
  // Dispatch update event for other tabs
  window.dispatchEvent(new CustomEvent('classvault-db-update', { 
    detail: { type: 'claim', username, profile: session.user }
  }));
  
  return session;
}

export async function logout(): Promise<void> {
  _profileCache = null;
  _profileCacheTime = 0;
  const { error } = await supabase.auth.signOut();
  if (error) handleError(error);
}

export async function getCurrentUser(): Promise<Profile | null> {
  return await getProfileFromSession();
}

// ============ Profiles ============

export async function getProfiles(): Promise<Profile[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('username');
  
  if (error) handleError(error);
  return data as Profile[];
}

export async function getProfile(id: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', id)
    .single();
  
  if (error) return null;
  return data as Profile;
}

export async function getProfileByUsername(username: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('username', username)
    .single();
  
  if (error) return null;
  return data as Profile;
}

export async function createProfile(profile: Omit<Profile, 'id' | 'created_at' | 'updated_at'>): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .insert([{
      username: profile.username,
      display_name: profile.display_name,
      role: profile.role,
      password_set: false,
      permissions: profile.permissions || []
    }])
    .select()
    .single();
  
  if (error) handleError(error);
  
  // Dispatch update event
  window.dispatchEvent(new CustomEvent('classvault-db-update', { 
    detail: { type: 'create', profile: data }
  }));
  
  return data as Profile;
}

export async function updateProfile(id: string, updates: Partial<Profile>): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .update({
      display_name: updates.display_name,
      role: updates.role,
      permissions: updates.permissions
    })
    .eq('id', id)
    .select()
    .single();
  
  if (error) handleError(error);
  
  window.dispatchEvent(new CustomEvent('classvault-db-update', { 
    detail: { type: 'update', profile: data }
  }));
  
  return data as Profile;
}

export async function deleteProfile(id: string): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .delete()
    .eq('id', id);
  
  if (error) handleError(error);
  
  window.dispatchEvent(new CustomEvent('classvault-db-update', { 
    detail: { type: 'delete', id }
  }));
}

// ============ Messages ============

export async function getMessages(options?: { 
  senderId?: string; 
  recipientId?: string | null;
  groupId?: string | null;
  parentId?: string | null;
  limit?: number;
}): Promise<Message[]> {
  let query = supabase
    .from('messages')
    .select('id, sender_id, sender_username, sender_anonymous, recipient_id, group_id, content, created_at, is_read, parent_id, file_url, file_name, file_type, file_size')
    .order('created_at', { ascending: false });
  
  if (options?.senderId) {
    query = query.eq('sender_id', options.senderId);
  }
  
  // Broadcast feed: recipientId is null
  if (options?.recipientId === null) {
    query = query.is('recipient_id', null).is('parent_id', null);
  } else if (options?.recipientId) {
    query = query.eq('recipient_id', options.recipientId).is('parent_id', null);
  }
  
  if (options?.groupId) {
    query = query.eq('group_id', options.groupId);
  }
  
  if (options?.limit) {
    query = query.limit(options.limit);
  }
  
  const { data, error } = await query;
  if (error) handleError(error);
  
  let messages = (data || []) as Message[];
  
  // Super owner sees real identity behind anonymous posts
  let currentProfile = null;
  try { currentProfile = await getProfileFromSession(); } catch {}
  const isSuperOwner = currentProfile?.role === 'super_owner';
  
  // ONLY attach real identity for super_owner - never expose to students
  if (isSuperOwner && messages.length > 0) {
    const senderIds = [...new Set(messages.map(m => m.sender_id).filter(Boolean))];
    const { data: sendersData } = await supabase
      .from('profiles')
      .select('id, username')
      .in('id', senderIds);
    
    const senderMap: Record<string, string> = {};
    (sendersData || []).forEach((s: any) => { senderMap[s.id] = s.username; });
    
    messages = messages.map(m => ({
      ...m,
      real_sender_username: m.sender_anonymous ? (senderMap[m.sender_id] || null) : null
    })) as Message[];
  } else {
    // Strip any real identity from non-superowners
    messages = messages.map(m => ({ ...m, real_sender_username: null })) as Message[];
  }
  
  // Fetch replies for broadcast messages (skip for performance if no messages)
  if (options?.recipientId === null && messages.length > 0) {
    const parentIds = messages.map(m => m.id);
    const { data: repliesData } = await supabase
      .from('messages')
      .select('id, sender_id, sender_username, sender_anonymous, content, created_at, parent_id, file_url, file_name')
      .in('parent_id', parentIds)
      .order('created_at', { ascending: true });
    
    let replies = (repliesData || []) as Message[];
    
    if (isSuperOwner && replies.length > 0) {
      const replySenderIds = [...new Set(replies.map(r => r.sender_id).filter(Boolean))];
      const { data: replySendersData } = await supabase
        .from('profiles')
        .select('id, username')
        .in('id', replySenderIds);
      const replySenderMap: Record<string, string> = {};
      (replySendersData || []).forEach((s: any) => { replySenderMap[s.id] = s.username; });
      replies = replies.map(r => ({
        ...r,
        real_sender_username: r.sender_anonymous ? (replySenderMap[r.sender_id] || null) : null
      })) as Message[];
    }
    
    return messages.map(msg => ({
      ...msg,
      file_path: msg.file_url || null,
      real_sender_username: (isSuperOwner && msg.sender_anonymous) ? (msg as any).real_sender_username : null,
      replies: replies.filter(r => r.parent_id === msg.id).map(r => ({
        ...r,
        file_path: r.file_url || null,
        real_sender_username: (isSuperOwner && r.sender_anonymous) ? (r as any).real_sender_username : null
      }))
    }));
  }
  
  // Strip real identity - NEVER expose to non-superowners
  return messages.map(m => ({
    ...m,
    file_path: m.file_url || null,
    real_sender_username: (isSuperOwner && m.sender_anonymous) ? (m as any).real_sender_username : null
  }));
}

export async function getMessage(id: string): Promise<Message | null> {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('id', id)
    .single();
  
  if (error) return null;
  return data as Message;
}

export async function createMessage(message: Omit<Message, 'id' | 'created_at' | 'updated_at'>): Promise<Message> {
  const { data, error } = await supabase
    .from('messages')
    .insert([{
      sender_id: message.sender_id,
      recipient_id: message.recipient_id,
      content: message.content,
      file_url: message.file_url,
      file_name: message.file_name,
      file_type: message.file_type,
      is_read: message.is_read || false,
      parent_id: message.parent_id || null
    }])
    .select()
    .single();
  
  if (error) handleError(error);
  
  window.dispatchEvent(new CustomEvent('classvault-db-update', { 
    detail: { type: 'message', message: data }
  }));
  
  return data as Message;
}

export async function updateMessage(id: string, updates: Partial<Message>): Promise<Message> {
  const { data, error } = await supabase
    .from('messages')
    .update({
      content: updates.content,
      is_read: updates.is_read
    })
    .eq('id', id)
    .select()
    .single();
  
  if (error) handleError(error);
  return data as Message;
}

export async function deleteMessage(id: string): Promise<void> {
  const { error } = await supabase
    .from('messages')
    .delete()
    .eq('id', id);
  
  if (error) handleError(error);
}

export async function getConversation(userId1: string, userId2: string): Promise<Message[]> {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .or(`and(sender_id.eq.${userId1},recipient_id.eq.${userId2}),and(sender_id.eq.${userId2},recipient_id.eq.${userId1})`)
    .order('created_at', { ascending: true });
  
  if (error) handleError(error);
  return data as Message[];
}

// ============ Reports ============

export async function getReports(): Promise<Report[]> {
  const { data, error } = await supabase
    .from('reports')
    .select('*')
    .order('created_at', { ascending: false });
  
  if (error) handleError(error);
  return data as Report[];
}

export async function getReport(id: string): Promise<Report | null> {
  const { data, error } = await supabase
    .from('reports')
    .select('*')
    .eq('id', id)
    .single();
  
  if (error) return null;
  return data as Report;
}

export async function createReport(report: any): Promise<any> {
  const profile = await getProfileFromSession();
  
  // Handle message report format from MessageCard
  if (report.messageId) {
    const { data, error } = await supabase
      .from('reports')
      .insert([{
        created_by: profile?.id || null,
        reporter_username: profile?.username || null,
        message_id: report.messageId,
        reason: report.reason,
        details: report.details || null,
        status: 'open'
      }])
      .select()
      .single();
    if (error) handleError(error);
    return data;
  }
  
  // Handle grade report format
  const { data, error } = await supabase
    .from('reports')
    .insert([{
      created_by: report.created_by,
      student_id: report.student_id,
      title: report.title,
      description: report.description,
      grade: report.grade,
      status: report.status || 'draft',
      file_url: report.file_url
    }])
    .select()
    .single();
  
  if (error) handleError(error);
  return data;
}

export async function updateReport(id: string, updates: Partial<Report>): Promise<Report> {
  const { data, error } = await supabase
    .from('reports')
    .update({
      title: updates.title,
      description: updates.description,
      grade: updates.grade,
      status: updates.status,
      file_url: updates.file_url
    })
    .eq('id', id)
    .select()
    .single();
  
  if (error) handleError(error);
  return data as Report;
}

export async function deleteReport(id: string): Promise<void> {
  const { error } = await supabase
    .from('reports')
    .delete()
    .eq('id', id);
  
  if (error) handleError(error);
}

// ============ Warnings ============

export async function getWarnings(): Promise<Warning[]> {
  const profile = await getProfileFromSession();
  if (!profile) return [];
  
  const { data, error } = await supabase
    .from('warnings')
    .select('id, student_id, title, description, type, is_resolved, read, created_at')
    .eq('student_id', profile.id)
    .order('created_at', { ascending: false })
    .limit(50);
  
  if (error) return [];
  return (data || []) as Warning[];
}

export async function getWarning(id: string): Promise<Warning | null> {
  const { data, error } = await supabase
    .from('warnings')
    .select('*')
    .eq('id', id)
    .single();
  
  if (error) return null;
  return data as Warning;
}

export async function createWarning(warning: Omit<Warning, 'id' | 'created_at' | 'updated_at'>): Promise<Warning> {
  const { data, error } = await supabase
    .from('warnings')
    .insert([{
      student_id: warning.student_id,
      created_by: warning.created_by,
      title: warning.title,
      description: warning.description,
      type: warning.type,
      is_resolved: warning.is_resolved || false
    }])
    .select()
    .single();
  
  if (error) handleError(error);
  return data as Warning;
}

export async function updateWarning(id: string, updates: Partial<Warning>): Promise<Warning> {
  const { data, error } = await supabase
    .from('warnings')
    .update({
      title: updates.title,
      description: updates.description,
      type: updates.type,
      is_resolved: updates.is_resolved
    })
    .eq('id', id)
    .select()
    .single();
  
  if (error) handleError(error);
  return data as Warning;
}

export async function deleteWarning(id: string): Promise<void> {
  const { error } = await supabase
    .from('warnings')
    .delete()
    .eq('id', id);
  
  if (error) handleError(error);
}

// ============ Username Requests ============

export async function getUsernameRequests(): Promise<UsernameRequest[]> {
  const { data, error } = await supabase
    .from('username_requests')
    .select('*')
    .order('created_at', { ascending: false });
  
  if (error) handleError(error);
  return data as UsernameRequest[];
}

export async function createUsernameRequest(
  request: Omit<UsernameRequest, 'id' | 'created_at' | 'updated_at'>
): Promise<UsernameRequest> {
  const { data, error } = await supabase
    .from('username_requests')
    .insert([{
      requested_by: request.requested_by,
      requested_username: request.requested_username,
      status: 'pending',
      reason: request.reason
    }])
    .select()
    .single();
  
  if (error) handleError(error);
  return data as UsernameRequest;
}

export async function updateUsernameRequest(
  id: string, 
  updates: Partial<UsernameRequest>
): Promise<UsernameRequest> {
  const { data, error } = await supabase
    .from('username_requests')
    .update({
      status: updates.status,
      reviewed_by: updates.reviewed_by,
      reviewed_at: updates.reviewed_at ? new Date().toISOString() : undefined,
      reason: updates.reason
    })
    .eq('id', id)
    .select()
    .single();
  
  if (error) handleError(error);
  return data as UsernameRequest;
}

// ============ App Settings ============

export async function getAppSettings(): Promise<AppSettings> {
  const { data, error } = await supabase
    .from('app_settings')
    .select('*');
  
  if (error) handleError(error);
  
  // Convert array to object
  const settings: Record<string, any> = {};
  data.forEach(item => {
    settings[item.key] = item.value;
  });
  
  return settings as AppSettings;
}

export async function updateAppSetting(key: string, value: any): Promise<void> {
  const { error } = await supabase
    .from('app_settings')
    .upsert({
      key,
      value,
      updated_at: new Date().toISOString()
    });
  
  if (error) handleError(error);
}


export async function isUserAdmin(userId: string): Promise<boolean> {
  const profile = await getProfile(userId);
  return profile?.role === 'admin' || profile?.role === 'teacher';
}

// ============ Database Events ============

export function onDatabaseUpdate(callback: (event: any) => void): () => void {
  // Local event listener for same-tab updates
  const handler = (event: CustomEvent) => {
    callback(event.detail);
  };
  window.addEventListener('classvault-db-update', handler as EventListener);

  // Supabase realtime for cross-tab/cross-device updates
  const channel = supabase
    .channel('db-changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, 
      () => callback({ type: 'message' }))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'username_requests' }, 
      () => callback({ type: 'username_request' }))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'warnings' }, 
      () => callback({ type: 'warning' }))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'reports' }, 
      () => callback({ type: 'report' }))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, 
      () => callback({ type: 'profile' }))
    .subscribe();

  return () => {
    window.removeEventListener('classvault-db-update', handler as EventListener);
    supabase.removeChannel(channel);
  };
}

// ============ ADMIN FUNCTIONS ============

// Get admin profiles (teachers + admins)
export async function getAdminProfiles(): Promise<Profile[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, display_name, role, pending_role, email, status, anonymous, hide_from_dms, auth_user_id, permissions, suspended_until, suspension_reason, created_at, updated_at')
    .order('username');
  
  if (error) handleError(error);
  return (data || []) as Profile[];
}

// Get settings
export async function getSettings(): Promise<any[]> {
  const { data, error } = await supabase
    .from('app_settings')
    .select('*');
  
  if (error) handleError(error);
  return data || [];
}

// Check if user has permission
export async function hasPermission(profileId: string, permissionKey: string): Promise<boolean> {
  // Owners and super owners always have all permissions
  const profile = await getProfile(profileId);
  if (profile && ['owner', 'super_owner'].includes(profile.role)) {
    return true;
  }
  
  const { data, error } = await supabase
    .from('admin_permissions')
    .select('*')
    .eq('admin_id', profileId)
    .eq('permission_key', permissionKey)
    .single();
  
  if (error) return false;
  return data?.allowed === true;
}

// Get admin messages (broadcasts + DMs)
export async function getAdminMessages(): Promise<Message[]> {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  
  if (error) handleError(error);
  const messages = (data || []) as Message[];
  
  // Attach recipient usernames for DM display
  const recipientIds = [...new Set(messages.filter(m => m.recipient_id).map(m => m.recipient_id))];
  if (recipientIds.length > 0) {
    const { data: recipients } = await supabase
      .from('profiles')
      .select('id, username')
      .in('id', recipientIds);
    const recMap = Object.fromEntries((recipients || []).map((r: any) => [r.id, r.username]));
    return messages.map(m => ({ ...m, recipient_username: m.recipient_id ? recMap[m.recipient_id] : null })) as any;
  }
  
  return messages;
}

// Get admin reports
export async function getAdminReports(): Promise<Report[]> {
  const { data, error } = await supabase
    .from('reports')
    .select('*')
    .order('created_at', { ascending: false });
  
  if (error) handleError(error);
  return data as Report[];
}

// Get username requests
export async function getAdminUsernameRequests(): Promise<UsernameRequest[]> {
  const { data, error } = await supabase
    .from('username_requests')
    .select('*')
    .order('created_at', { ascending: false });
  
  if (error) handleError(error);
  return data as UsernameRequest[];
}

// Get activity logs
export async function getAdminActivityLogs(): Promise<any[]> {
  // If you have an activity_logs table, query it
  // For now, return empty array
  return [];
}

// Get admin permissions
export async function getAdminPermissions(): Promise<any[]> {
  const { data, error } = await supabase
    .from('admin_permissions')
    .select('*');
  
  if (error) handleError(error);
  return data || [];
}

// Set setting
export async function setSetting(setting: { key: string; value: any }): Promise<void> {
  const { error } = await supabase
    .from('app_settings')
    .upsert({
      key: setting.key,
      value: setting.value,
      updated_at: new Date().toISOString()
    });
  
  if (error) handleError(error);
}

// Create account (with permissions)
export async function createAccount(data: { 
  username: string; 
  role: string; 
  permissions?: Record<string, boolean> 
}): Promise<Profile> {
  // First create the profile
  const profile = await createProfile({
    username: data.username,
    display_name: data.username,
    role: data.role,
    permissions: []
  });

  // If admin and permissions provided, add them
  if ((data.role === 'admin' || data.role === 'owner') && data.permissions) {
    for (const [key, value] of Object.entries(data.permissions)) {
      if (value) {
        const { error } = await supabase
          .from('admin_permissions')
          .insert([{
            admin_id: profile.id,
            permission: key,
            granted_at: new Date().toISOString()
          }]);
        
        if (error) console.error('Failed to add permission:', key, error);
      }
    }
  }

  return profile;
}

// Remove account (soft delete)
export async function removeAccount(data: { profileId: string }): Promise<void> {
  // Soft delete by setting status or just delete
  await deleteProfile(data.profileId);
}

// Unsuspend account
export async function unsuspendAccount(data: { profileId: string }): Promise<void> {
  // Update profile status
  const { error } = await supabase
    .from('profiles')
    .update({
      status: 'active',
      suspended_until: null,
      suspension_reason: null
    })
    .eq('id', data.profileId);
  
  if (error) handleError(error);
}

// Warn account
export async function warnAccount(data: { profileId: string; message: string }): Promise<void> {
  // Create a warning record
  const { error } = await supabase
    .from('warnings')
    .insert([{
      student_id: data.profileId,
      created_by: (await getCurrentUser())?.id || data.profileId,
      title: 'Warning',
      description: data.message,
      type: 'warning',
      is_resolved: false
    }]);
  
  if (error) handleError(error);
}

// Suspend account
export async function suspendAccount(data: { 
  profileId: string; 
  days: number; 
  reason: string 
}): Promise<void> {
  const suspendedUntil = new Date();
  suspendedUntil.setDate(suspendedUntil.getDate() + data.days);
  
  const { error } = await supabase
    .from('profiles')
    .update({
      status: 'suspended',
      suspended_until: suspendedUntil.toISOString(),
      suspension_reason: data.reason
    })
    .eq('id', data.profileId);
  
  if (error) handleError(error);
}

// Change username
export async function changeUsername(data: { 
  profileId: string; 
  newUsername: string 
}): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({
      username: data.newUsername
    })
    .eq('id', data.profileId);
  
  if (error) handleError(error);
}

// Resolve username request
export async function resolveUsernameRequest(data: {
  requestId: string;
  approve: boolean;
  note?: string | null;
}): Promise<void> {
  if (data.approve) {
    // Get the request first
    const { data: request, error: fetchError } = await supabase
      .from('username_requests')
      .select('*')
      .eq('id', data.requestId)
      .single();
    
    if (fetchError) handleError(fetchError);
    
    // Update the username
    if (request) {
      await changeUsername({
        profileId: request.requested_by,
        newUsername: request.requested_username
      });
    }
  }
  
  // Update request status
  const { error } = await supabase
    .from('username_requests')
    .update({
      status: data.approve ? 'approved' : 'rejected',
      reviewed_at: new Date().toISOString(),
      reason: data.note || null
    })
    .eq('id', data.requestId);
  
  if (error) handleError(error);
}

// Resolve report
export async function resolveReport(data: { reportId: string }): Promise<void> {
  const { error } = await supabase
    .from('reports')
    .update({
      status: 'resolved'
    })
    .eq('id', data.reportId);
  
  if (error) handleError(error);
}

// Update admin permissions
export async function updateAdminPermissions(data: {
  adminId: string;
  permissions: Record<string, boolean>;
}): Promise<void> {
  // Delete existing permissions
  const { error: deleteError } = await supabase
    .from('admin_permissions')
    .delete()
    .eq('admin_id', data.adminId);
  
  if (deleteError) handleError(deleteError);
  
  // Add new permissions
  for (const [key, value] of Object.entries(data.permissions)) {
    if (value) {
      const { error } = await supabase
        .from('admin_permissions')
        .insert([{
          admin_id: data.adminId,
          permission: key,
          granted_at: new Date().toISOString()
        }]);
      
      if (error) console.error('Failed to add permission:', key, error);
    }
  }
}



// ============ GroupChat Type ============
export interface GroupChat {
  id: string;
  name: string;
  description: string;
  members: string[];
  created_by: string;
  avatar_color: string;
  created_at: string;
  updated_at: string;
}

// ============ Missing Functions ============

export async function sendMessage(message: {
  content: string;
  recipientId?: string | null;
  recipient_id?: string | null;
  anonymous?: boolean;
  parentId?: string | null;
  parent_id?: string | null;
  file?: { name: string; size: number; dataUrl: string } | null;
  file_url?: string;
  file_name?: string;
  file_type?: string;
  file_size?: number;
}): Promise<Message> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  
  const profile = await getProfileFromSession();
  if (!profile) throw new Error('Profile not found');

  // Handle file object from MessageComposer
  let fileUrl = message.file_url || null;
  let fileName = message.file_name || null;
  let fileSize: number | null = message.file_size || null;
  let fileType = message.file_type || null;
  
  if (message.file) {
    fileUrl = message.file.dataUrl;
    fileName = message.file.name;
    fileSize = message.file.size;
    const ext = message.file.name.split('.').pop()?.toLowerCase();
    fileType = ext || 'unknown';
  }

  const { data, error } = await supabase
    .from('messages')
    .insert({
      sender_id: profile.id,
      sender_username: profile.anonymous ? 'Anonymous' : profile.username,
      sender_anonymous: profile.anonymous || false,
      recipient_id: message.recipientId || message.recipient_id || null,
      content: message.content,
      file_url: fileUrl,
      file_name: fileName,
      file_type: fileType,
      file_size: fileSize,
      is_read: false,
      parent_id: message.parentId || message.parent_id || null,
    })
    .select()
    .single();

  if (error) handleError(error);
  window.dispatchEvent(new CustomEvent('classvault-db-update', { detail: { type: 'message' } }));
  return { ...data, file_path: data?.file_url || null };
}

export async function setAnonymous(options: { anonymous: boolean }): Promise<void> {
  const profile = await getProfileFromSession();
  if (!profile) throw new Error('Profile not found');

  const { error } = await supabase
    .from('profiles')
    .update({ anonymous: options.anonymous })
    .eq('id', profile.id);

  if (error) handleError(error);
  window.dispatchEvent(new CustomEvent('classvault-db-update', { detail: { type: 'profile' } }));
}

export async function setHideFromDMs(options: { hidden: boolean }): Promise<void> {
  const profile = await getProfileFromSession();
  if (!profile) throw new Error('Profile not found');

  const { error } = await supabase
    .from('profiles')
    .update({ hide_from_dms: options.hidden })
    .eq('id', profile.id);

  if (error) handleError(error);
  window.dispatchEvent(new CustomEvent('classvault-db-update', { detail: { type: 'profile' } }));
}

export async function getPublicProfiles(): Promise<Profile[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .neq('status', 'removed')
    .neq('hide_from_dms', true)
    .order('username');
  if (error) handleError(error);
  return data || [];
}

export async function getGroupChats(): Promise<any[]> {
  // Returns empty array if group chats table doesn't exist
  try {
    const { data, error } = await supabase
      .from('group_chats')
      .select('*');
    if (error) return [];
    return data || [];
  } catch {
    return [];
  }
}

export async function createGroupChat(chat: { name: string; members: string[] }): Promise<any> {
  try {
    const { data, error } = await supabase
      .from('group_chats')
      .insert(chat)
      .select()
      .single();
    if (error) handleError(error);
    return data;
  } catch {
    throw new Error('Group chats not supported yet');
  }
}

export async function updateGroupChat(idOrOptions: string | { groupId: string; name?: string; description?: string; members?: string[] }, updates?: any): Promise<any> {
  try {
    let id: string;
    let updateData: any;
    
    if (typeof idOrOptions === 'string') {
      id = idOrOptions;
      updateData = updates;
    } else {
      id = idOrOptions.groupId;
      updateData = {
        name: idOrOptions.name,
        description: idOrOptions.description,
        members: idOrOptions.members,
      };
    }
    
    const { data, error } = await supabase
      .from('group_chats')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();
    if (error) handleError(error);
    return data;
  } catch (e: any) {
    throw new Error(e.message || 'Group chats not supported yet');
  }
}

export async function requestUsernameChange(options: { requested: string }): Promise<void> {
  const profile = await getProfileFromSession();
  if (!profile) throw new Error('Profile not found');

  const { error } = await supabase
    .from('username_requests')
    .insert({
      requested_by: profile.id,
      current_username: profile.username,
      requested_username: options.requested,
      status: 'pending'
    });

  if (error) handleError(error);
  window.dispatchEvent(new CustomEvent('classvault-db-update', { detail: { type: 'username_request' } }));
}

export async function changePassword(options: { newPassword: string }): Promise<void> {
  const { error } = await supabase.auth.updateUser({
    password: options.newPassword
  });
  if (error) handleError(error);
}


export async function getMyUsernameRequests(): Promise<UsernameRequest[]> {
  const profile = await getProfileFromSession();
  if (!profile) return [];
  const { data, error } = await supabase
    .from('username_requests')
    .select('*')
    .eq('requested_by', profile.id)
    .order('created_at', { ascending: false });
  if (error) return [];
  return (data || []) as UsernameRequest[];
}

export async function markWarningRead(options: { warningId: string }): Promise<void> {
  const { error } = await supabase
    .from('warnings')
    .update({ read: true })
    .eq('id', options.warningId);
  if (error) handleError(error);
  window.dispatchEvent(new CustomEvent('classvault-db-update', { detail: { type: 'warning' } }));
}



export async function getSettingValue(key: string): Promise<any> {
  const { data, error } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', key)
    .single();
  if (error || !data) return null;
  return data.value;
}

export function getMockFileUrl(filePath: string | null | undefined): string | null {
  if (!filePath) return null;
  // Return a constructed URL or the path itself
  return filePath;
}


export async function markMessagesRead(options: { senderId: string }): Promise<void> {
  const profile = await getProfileFromSession();
  if (!profile) return;
  
  const { error } = await supabase
    .from('messages')
    .update({ is_read: true })
    .eq('recipient_id', profile.id)
    .eq('sender_id', options.senderId)
    .eq('is_read', false);
  
  if (error) return;
  window.dispatchEvent(new CustomEvent('classvault-db-update', { detail: { type: 'message' } }));
}


export async function getAllDirectMessages(): Promise<any[]> {
  const profile = await getProfileFromSession();
  if (!profile || profile.role !== 'super_owner') {
    throw new Error('Only super owner can view all direct messages');
  }
  
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .not('recipient_id', 'is', null)
    .order('created_at', { ascending: false })
    .limit(200);
  
  if (error) handleError(error);
  
  const messages = (data || []) as any[];
  if (messages.length === 0) return [];
  
  const userIds = [...new Set([
    ...messages.map(m => m.sender_id),
    ...messages.map(m => m.recipient_id)
  ].filter(Boolean))];
  
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, username')
    .in('id', userIds);
  
  const profileMap: Record<string, string> = {};
  (profiles || []).forEach((p: any) => { profileMap[p.id] = p.username; });
  
  return messages.map(m => ({
    ...m,
    real_sender_username: profileMap[m.sender_id] || 'Unknown',
    real_recipient_username: profileMap[m.recipient_id] || 'Unknown'
  }));
}


export async function getKeywordAlerts(): Promise<any[]> {
  const { data, error } = await supabase
    .from('keyword_alerts')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) return [];
  return data || [];
}

export async function addKeywordAlert(keyword: string): Promise<void> {
  const profile = await getProfileFromSession();
  const { error } = await supabase
    .from('keyword_alerts')
    .insert({ keyword: keyword.toLowerCase().trim(), created_by: profile?.id || null });
  if (error) throw new Error(error.message || 'Failed to add keyword');
}

export async function removeKeywordAlert(id: string): Promise<void> {
  const { error } = await supabase
    .from('keyword_alerts')
    .delete()
    .eq('id', id);
  if (error) handleError(error);
}

export async function getKeywordMatches(): Promise<any[]> {
  const { data, error } = await supabase
    .from('keyword_matches')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) return [];
  return data || [];
}

export async function markKeywordMatchRead(id: string): Promise<void> {
  const { error } = await supabase
    .from('keyword_matches')
    .update({ read: true })
    .eq('id', id);
  if (error) return;
}

export async function getUnreadKeywordMatchCount(): Promise<number> {
  const { count, error } = await supabase
    .from('keyword_matches')
    .select('*', { count: 'exact', head: true })
    .eq('read', false);
  if (error) return 0;
  return count || 0;
}

export const dbAPI = {
  // Session
  getSession,
  onAuthStateChange,
  
  // Auth
  login,
  claimAccount,
  logout,
  getCurrentUser,
  
  // Profiles
  getProfiles,
  getProfile,
  getProfileByUsername,
  createProfile,
  updateProfile,
  deleteProfile,
  
  // Messages
  getMessages,
  getMessage,
  createMessage,
  updateMessage,
  deleteMessage,
  getConversation,
  
  // Reports
  getReports,
  getReport,
  createReport,
  updateReport,
  deleteReport,
  
  // Warnings
  getWarnings,
  getWarning,
  createWarning,
  updateWarning,
  deleteWarning,
  
  // Username Requests
  getUsernameRequests,
  createUsernameRequest,
  updateUsernameRequest,
  
  // Settings
  getAppSettings,
  updateAppSetting,
  
  // Admin Functions (NEW)
  getAdminProfiles,
  getSettings,
  hasPermission,
  getAdminMessages,
  getAdminReports,
  getAdminUsernameRequests,
  getAdminActivityLogs,
  getAdminPermissions,
  setSetting,
  createAccount,
  removeAccount,
  unsuspendAccount,
  warnAccount,
  suspendAccount,
  changeUsername,
  resolveUsernameRequest,
  resolveReport,
  updateAdminPermissions,
  
  // Missing functions
  sendMessage,
  setAnonymous,
  setHideFromDMs,
  getPublicProfiles,
  getGroupChats,
  createGroupChat,
  updateGroupChat,
  requestUsernameChange,
  changePassword,
  
  getMyUsernameRequests,
  getAllDirectMessages,
  getKeywordAlerts,
  addKeywordAlert,
  removeKeywordAlert,
  getKeywordMatches,
  markKeywordMatchRead,
  getUnreadKeywordMatchCount,
  markWarningRead,

  markMessagesRead,
  getSettingValue,
  getMockFileUrl,

  onDatabaseUpdate,
  onAuthStateChange
};
