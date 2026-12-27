import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  ApiError,
  issueAccessToken,
  setAccessToken,
  setUnauthorizedHandler,
} from '../api/client';
import { fetchMe, pushApi } from '../api/queries';
import type { User } from '../api/types';
import { isAdminToken } from '../lib/jwt';
import { releasePushDevice, syncPushDevice } from '../lib/push';

type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  /** access token의 rules에 admin이 있는지 (관리자 메뉴 노출용, 권한 확인은 서버가 한다) */
  isAdmin: boolean;
  /** /auth/callback 에서 호출: cookie의 refresh token으로 access token 발급 */
  completeLogin: () => Promise<void>;
  /** 이 기기의 푸시 구독을 지운 뒤 로그아웃 */
  logout: () => Promise<void>;
  /** 자동 로그인이 요청 속도 제한(429)으로 실패했을 때의 안내 문구. 로그인 화면에 표시 */
  autoLoginError: string | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * 백엔드에 로그아웃 API가 없어 refresh token cookie가 남으므로,
 * 로그아웃 후에는 이 플래그가 있는 동안 자동 로그인을 하지 않음
 */
const LOGGED_OUT_KEY = 'income.loggedOut';
export const CALLBACK_PATH = '/auth/callback';

const storage = {
  isLoggedOut: () => {
    try {
      return localStorage.getItem(LOGGED_OUT_KEY) === '1';
    } catch {
      return false;
    }
  },
  setLoggedOut: (value: boolean) => {
    try {
      if (value) localStorage.setItem(LOGGED_OUT_KEY, '1');
      else localStorage.removeItem(LOGGED_OUT_KEY);
    } catch {
      /* storage 사용 불가 환경은 무시 */
    }
  },
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [autoLoginError, setAutoLoginError] = useState<string | null>(null);

  const signOutLocally = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setIsAdmin(false);
    setStatus('anonymous');
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(signOutLocally);
    return () => setUnauthorizedHandler(null);
  }, [signOutLocally]);

  // 앱 진입 시 refresh token cookie가 살아 있으면 자동 로그인 (callback 화면은 직접 처리)
  useEffect(() => {
    if (window.location.pathname === CALLBACK_PATH) return;
    if (storage.isLoggedOut()) {
      setStatus('anonymous');
      return;
    }
    let cancelled = false;
    let admin = false;
    issueAccessToken()
      .then((token) => {
        admin = isAdminToken(token);
        return fetchMe();
      })
      .then((me) => {
        if (cancelled) return;
        setUser(me);
        setIsAdmin(admin);
        setStatus('authenticated');
      })
      .catch((error) => {
        if (cancelled) return;
        // 429는 쿠키가 살아 있어도 실패하므로, 로그인 화면에서 잠시 후 다시 시도하라고 안내
        if (error instanceof ApiError && error.status === 429) setAutoLoginError(error.message);
        signOutLocally();
      });
    return () => {
      cancelled = true;
    };
  }, [signOutLocally]);

  const completeLogin = useCallback(async () => {
    storage.setLoggedOut(false);
    const token = await issueAccessToken();
    const me = await fetchMe();
    setAutoLoginError(null);
    setUser(me);
    setIsAdmin(isAdminToken(token));
    setStatus('authenticated');
  }, []);

  // 로그인되면 이 기기의 푸시 구독을 서버와 다시 맞춘다 (화면은 기다리지 않는다).
  // 401로 로그아웃될 때는 구독을 그대로 둔다: 같은 사용자가 다시 로그인하면 계속 받고, 다른 사용자면 여기서 해지된다
  useEffect(() => {
    if (status === 'authenticated' && user) void syncPushDevice(user.id, pushApi);
  }, [status, user]);

  const logout = useCallback(async () => {
    storage.setLoggedOut(true);
    // 서버의 구독을 지우려면 access token이 필요해 로그아웃 처리 전에 한다 (실패·지연해도 로그아웃은 된다)
    await releasePushDevice(pushApi);
    queryClient.clear();
    signOutLocally();
  }, [queryClient, signOutLocally]);

  const value = useMemo(
    () => ({ status, user, isAdmin, completeLogin, logout, autoLoginError }),
    [status, user, isAdmin, completeLogin, logout, autoLoginError],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth는 AuthProvider 안에서 사용하세요.');
  return ctx;
};
