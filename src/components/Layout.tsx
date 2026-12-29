import AccountBalanceOutlined from '@mui/icons-material/AccountBalanceOutlined';
import AccountBalanceWalletOutlined from '@mui/icons-material/AccountBalanceWalletOutlined';
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined';
import Add from '@mui/icons-material/Add';
import CreditCardOutlined from '@mui/icons-material/CreditCardOutlined';
import DarkModeOutlined from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlined from '@mui/icons-material/LightModeOutlined';
import Logout from '@mui/icons-material/Logout';
import Menu from '@mui/icons-material/Menu';
import NotificationsOutlined from '@mui/icons-material/NotificationsOutlined';
import PaidOutlined from '@mui/icons-material/PaidOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import SavingsOutlined from '@mui/icons-material/SavingsOutlined';
import ShowChart from '@mui/icons-material/ShowChart';
import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined';
import {
  AppBar,
  Box,
  Button,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Tooltip,
  Typography,
  useColorScheme,
} from '@mui/material';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { onNotificationClick } from '../lib/push';
import { ErrorBoundary } from './ErrorBoundary';
import { RegisterPurchaseDialog } from './RegisterPurchaseDialog';
import type { SecurityOption } from './SecuritySearch';

const DRAWER_WIDTH = 232;

const NAV = [
  { to: '/', label: '통합잔고', icon: <AccountBalanceWalletOutlined /> },
  { to: '/dividends', label: '배당금', icon: <PaidOutlined /> },
  { to: '/returns', label: '기간 수익률', icon: <ShowChart /> },
  { to: '/tax-reserve', label: '세금 적립', icon: <ReceiptLongOutlined /> },
  { to: '/expenses', label: '지출 내역', icon: <CreditCardOutlined /> },
  { to: '/deposit-simulator', label: '예금 시뮬레이터', icon: <SavingsOutlined /> },
  { to: '/accounts', label: '계좌 관리', icon: <AccountBalanceOutlined /> },
];

/**
 * access token의 rules에 admin이 있을 때만 보이는 메뉴 (페이지 자체도 서버가 403으로 막는다).
 * 관리자 화면들은 AdminLayout의 탭으로 고르고, /admin/* 어디서든 이 메뉴가 강조된다
 */
const ADMIN_NAV = [{ to: '/admin', label: '관리자', icon: <AdminPanelSettingsOutlined /> }];

interface LayoutContext {
  /** 매수 등록 창 열기. security를 주면 추가 매수(종목 고정), accountId는 계좌 처음 값 */
  openRegister: (security?: SecurityOption, accountId?: number) => void;
}

export const useLayout = () => useOutletContext<LayoutContext>();

export function Layout() {
  const { logout, isAdmin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  // 푸시 알림을 누르면 service worker가 열린 탭에 이동할 경로를 보낸다
  useEffect(() => onNotificationClick((path) => navigate(path)), [navigate]);
  const { mode, systemMode, setMode } = useColorScheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [register, setRegister] = useState<{
    open: boolean;
    security: SecurityOption | null;
    accountId?: number;
  }>({ open: false, security: null });

  const openRegister = useCallback(
    (security?: SecurityOption, accountId?: number) =>
      setRegister({ open: true, security: security ?? null, accountId }),
    [],
  );
  const context = useMemo<LayoutContext>(() => ({ openRegister }), [openRegister]);

  const resolvedMode = mode === 'system' ? systemMode : mode;

  const drawer = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Toolbar sx={{ gap: 1 }}>
        <Box
          sx={{
            width: 28,
            height: 28,
            borderRadius: 1.5,
            bgcolor: 'primary.main',
            color: 'primary.contrastText',
            display: 'grid',
            placeItems: 'center',
            fontWeight: 700,
            fontSize: 15,
          }}
        >
          ₩
        </Box>
        <Typography variant="h6" sx={{ fontSize: 18 }}>
          배당인컴
        </Typography>
      </Toolbar>
      <List sx={{ px: 1.5 }}>
        {(isAdmin ? [...NAV, ...ADMIN_NAV] : NAV).map((item) => (
          <ListItemButton
            key={item.to}
            component={NavLink}
            to={item.to}
            end={item.to === '/'}
            onClick={() => setMobileOpen(false)}
            sx={{
              borderRadius: 2,
              mb: 0.5,
              '&.active': {
                bgcolor: 'action.selected',
                color: 'primary.main',
                '& .MuiListItemIcon-root': { color: 'primary.main' },
              },
            }}
          >
            <ListItemIcon sx={{ minWidth: 38 }}>{item.icon}</ListItemIcon>
            <ListItemText primary={item.label} slotProps={{ primary: { sx: { fontWeight: 600 } } }} />
          </ListItemButton>
        ))}
      </List>
      <Box sx={{ flex: 1 }} />
      <Box sx={{ p: 2 }}>
        <Button
          fullWidth
          variant="contained"
          startIcon={<Add />}
          onClick={() => {
            setMobileOpen(false);
            openRegister();
          }}
        >
          매수 등록
        </Button>
        <Button
          fullWidth
          variant="outlined"
          startIcon={<UploadFileOutlined />}
          component={NavLink}
          to="/toss-import"
          onClick={() => setMobileOpen(false)}
          sx={{ mt: 1 }}
        >
          일괄등록
        </Button>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar
        position="fixed"
        color="inherit"
        elevation={0}
        sx={{
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
          ml: { md: `${DRAWER_WIDTH}px` },
          borderBottom: 1,
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}
      >
        <Toolbar sx={{ gap: 1 }}>
          <IconButton
            edge="start"
            // 메뉴(Drawer)가 열리면 MUI가 #root에 aria-hidden을 거는데, 이 버튼에 포커스가 남아 있으면
            // 브라우저가 "Blocked aria-hidden … descendant retained focus" 경고를 낸다. 열기 전에 포커스를 뺀다
            onClick={(e) => {
              e.currentTarget.blur();
              setMobileOpen(true);
            }}
            sx={{ display: { md: 'none' } }}
            aria-label="메뉴 열기"
          >
            <Menu />
          </IconButton>
          <Box sx={{ flex: 1 }} />
          <Tooltip title={resolvedMode === 'dark' ? '라이트 모드' : '다크 모드'}>
            <IconButton onClick={() => setMode(resolvedMode === 'dark' ? 'light' : 'dark')}>
              {resolvedMode === 'dark' ? <LightModeOutlined /> : <DarkModeOutlined />}
            </IconButton>
          </Tooltip>
          <Tooltip title="알림 설정">
            <IconButton
              component={NavLink}
              to="/notifications"
              aria-label="알림 설정"
              sx={{ '&.active': { color: 'primary.main', bgcolor: 'action.selected' } }}
            >
              <NotificationsOutlined />
            </IconButton>
          </Tooltip>
          <Tooltip title="로그아웃">
            <IconButton onClick={() => void logout()} aria-label="로그아웃">
              <Logout />
            </IconButton>
          </Tooltip>
        </Toolbar>
      </AppBar>

      <Box component="nav" sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}>
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          sx={{ display: { xs: 'block', md: 'none' }, '& .MuiDrawer-paper': { width: DRAWER_WIDTH } }}
        >
          {drawer}
        </Drawer>
        <Drawer
          variant="permanent"
          open
          sx={{ display: { xs: 'none', md: 'block' }, '& .MuiDrawer-paper': { width: DRAWER_WIDTH } }}
        >
          {drawer}
        </Drawer>
      </Box>

      <Box
        component="main"
        sx={{ flex: 1, minWidth: 0, px: { xs: 2, sm: 3, lg: 4 }, py: 3, maxWidth: 1400, mx: 'auto' }}
      >
        <Toolbar />
        {/* 페이지에서 렌더링 오류가 나도 메뉴는 남기고, 다른 페이지로 가면 오류를 지운다 */}
        <ErrorBoundary resetKey={location.pathname}>
          <Outlet context={context} />
        </ErrorBoundary>
      </Box>

      <RegisterPurchaseDialog
        open={register.open}
        initialSecurity={register.security}
        initialAccountId={register.accountId}
        onClose={() => setRegister((s) => ({ ...s, open: false }))}
      />
    </Box>
  );
}
