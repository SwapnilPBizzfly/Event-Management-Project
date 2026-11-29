import React, { useMemo } from 'react';
import { useAuth } from '../../hooks/useAuth';
import useHomeEvents from '../../hooks/useHomeEvents';
import Footer from '../../components/common/Footer';
import HeroSection from '../../components/home/HeroSection';
import FeaturedEvents from '../../components/home/FeaturedEvents';
import CategoryBrowser from '../../components/home/CategoryBrowser';
import UpcomingEvents from '../../components/home/UpcomingEvents';
import WhyGather from '../../components/home/WhyGather';
import HowItWorks from '../../components/home/HowItWorks';
import BottomCta from '../../components/home/BottomCta';
import { eventBrowsePath } from '../../utils/eventPaths';

export default function HomePage() {
  const { user } = useAuth();
  const { events, loading, error, reload } = useHomeEvents();
  const role = user?.role;
  const browsePath = eventBrowsePath(role);

  const categories = useMemo(
    () => [...new Set(events.map((event) => event.eventType).filter(Boolean))].sort(),
    [events],
  );
  const featured = useMemo(() => events.slice(0, 3), [events]);

  return <>
    <a className="skip-link" href="#home-main">Skip to content</a>
    <main id="home-main" className="home-main">
      <HeroSection/>
      <FeaturedEvents events={featured} loading={loading} error={error} onRetry={reload}/>
      <CategoryBrowser categories={categories} loading={loading} role={role}/>
      <UpcomingEvents events={events} loading={loading} role={role}/>
      <WhyGather/>
      <HowItWorks/>
      <BottomCta authenticated={Boolean(user)} browsePath={browsePath}/>
    </main>
    <Footer/>
  </>;
}
