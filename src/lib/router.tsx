import { createContext, useContext, useEffect, useState, type AnchorHTMLAttributes, type ReactNode } from 'react';

export type RouteMatch =
  | { kind: 'home'; volumeSlug?: string }
  | { kind: 'section'; volumeSlug: string; sectionSlug: string };

export function parseRoute(pathname: string): RouteMatch {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') {
    return { kind: 'home' };
  }
  const parts = clean.split('/').filter(Boolean);
  if (parts.length === 1) {
    return { kind: 'home', volumeSlug: parts[0] };
  }
  return { kind: 'section', volumeSlug: parts[0], sectionSlug: parts[1] };
}

interface RouterContextValue {
  pathname: string;
  route: RouteMatch;
  navigate: (to: string) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

const basePath = (import.meta.env.BASE_URL ?? '/').replace(/\/$/, '');
const appPath = (path: string) => basePath && (path === basePath || path.startsWith(`${basePath}/`))
  ? path.slice(basePath.length) || '/'
  : path;
const sitePath = (path: string) => `${basePath}${path}`;

export function RouterProvider({ children }: { children: ReactNode }) {
  const [pathname, setPathname] = useState<string>(() => appPath(window.location.pathname || '/'));

  useEffect(() => {
    const onPopState = () => setPathname(appPath(window.location.pathname || '/'));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (to: string) => {
    if (to === appPath(window.location.pathname)) return;
    window.history.pushState({}, '', sitePath(to));
    setPathname(to);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const route = parseRoute(pathname);

  return (
    <RouterContext.Provider value={{ pathname, route, navigate }}>
      {children}
    </RouterContext.Provider>
  );
}

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    throw new Error('useRouter must be used inside RouterProvider');
  }
  return ctx;
}

interface LinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  to: string;
}

export function Link({ to, onClick, children, ...rest }: LinkProps) {
  const { navigate } = useRouter();

  return (
    <a
      href={sitePath(to)}
      onClick={(event) => {
        onClick?.(event);
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        ) {
          return;
        }
        event.preventDefault();
        navigate(to);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
