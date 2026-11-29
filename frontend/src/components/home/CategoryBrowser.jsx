import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Compass } from 'lucide-react';
import { LoadingState } from '../common/ui';
import { eventBrowsePath } from '../../utils/eventPaths';

export default function CategoryBrowser({ categories, loading, role }) {
  return <section className="home-category-section" aria-labelledby="home-categories-title">
    <div className="home-section-inner">
      <div className="eyebrow dark-eyebrow">FIND YOUR KIND OF GATHERING</div>
      <h2 id="home-categories-title">Browse by <em>category.</em></h2>
      {loading ? <LoadingState label="Finding categories…"/> : categories.length ? (
        <div className="home-category-list">
          {categories.map((category) => (
            <Link key={category} to={`${eventBrowsePath(role)}?eventType=${encodeURIComponent(category)}`}>
              <Compass size={16}/>{category}<ArrowRight size={14}/>
            </Link>
          ))}
        </div>
      ) : (
        <p className="home-muted">Event categories appear here as they are added to published events.</p>
      )}
    </div>
  </section>;
}
