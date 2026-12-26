import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { RouterProvider, useRouter } from './lib/router';
import { ThemeProvider } from './lib/theme';
import { HomePage } from './pages/HomePage';
import { SectionPage } from './pages/SectionPage';

function AppShell() {
  const { route } = useRouter();

  return (
    <div className="app-shell">
      <Header />
      <main className="main-content">
        {route.kind === 'home' && <HomePage initialVolumeSlug={route.volumeSlug} />}
        {route.kind === 'section' && (
          <SectionPage volumeSlug={route.volumeSlug} sectionSlug={route.sectionSlug} exhibitId={route.exhibitId} />
        )}
      </main>
      <Footer />
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <RouterProvider>
        <AppShell />
      </RouterProvider>
    </ThemeProvider>
  );
}

export default App;
