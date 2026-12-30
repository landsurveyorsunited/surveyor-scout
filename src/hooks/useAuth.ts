import { useState, useEffect, useCallback } from 'react';
import { User, UserType } from '../types.ts';
import { authService } from '../services/authService.ts';
import { session, SessionState } from '../services/session.ts';
import { useViewAs, applyViewAs } from '../services/viewAs.ts';

export const useAuth = () => {
  const [state, setState] = useState<SessionState>(session.get());

  useEffect(() => session.subscribe(setState) as () => void, []);
  // An admin previewing another member type gets that member's interface; the server still sees the admin.
  const previewRole = useViewAs();
  const viewAsRole = state.isAdmin ? previewRole : null;

  const login = useCallback(() => authService.login(), []);
  const logout = useCallback(() => authService.logout(), []);
  const completeProfile = useCallback(
    (data: { name: string; userType: UserType; email?: string } & Partial<User>) => authService.completeProfile(data),
    []
  );
  const updateUser = useCallback(async (updatedData: Partial<User>) => {
    const current = session.get().user;
    if (!current) return undefined;
    return authService.updateUser(current.id, updatedData);
  }, []);

  return {
    user: applyViewAs(state.user, viewAsRole),
    isLoading: !state.loaded,
    isAdmin: state.isAdmin && !viewAsRole,
    /** The real admin flag, true even while previewing another role. */
    realIsAdmin: state.isAdmin,
    viewAsRole,
    needsProfile: state.needsProfile,
    websimUsername: state.websimUsername,
    login,
    logout,
    completeProfile,
    updateUser,
  };
};
