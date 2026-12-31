import { HomeCareBands } from '@/features/home/components/home-care-bands';
import { HomeClinicsSection } from '@/features/home/components/home-clinics-section';
import { HomeHero } from '@/features/home/components/home-hero';
import { HomeNavbar } from '@/features/home/components/home-navbar';

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-text-primary">
      <HomeNavbar />
      <main className="flex-1">
        <HomeHero />
        <HomeClinicsSection />
        <HomeCareBands />
      </main>
    </div>
  );
}
