'use client';

import { useRef, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { api } from '@/lib/api';
import type { City, Story } from '@/lib/types';
import CityPanel from '@/components/map/CityPanel';

const PalestineMap = dynamic(() => import('@/components/map/PalestineMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-balad-night">
      <div className="animate-pulse text-balad-accent">Loading map...</div>
    </div>
  ),
});

export default function HomePage() {
  const [query,setQuery]=useState('');
  const [failed,setFailed]=useState(false);
  const active=useRef('');
  const router = useRouter();
  const [cities, setCities] = useState<City[]>([]);
  const [selectedCity, setSelectedCity] = useState<City | null>(null);
  const [panelStories, setPanelStories] = useState<Story[]>([]);
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.cities
      .list()
      .then(({ cities: c }) => setCities(c))
      .catch(()=>setFailed(true))
      .finally(() => setLoading(false));
  }, []);

  const handleCityClick = useCallback(async (city: City) => {
    active.current=city.id;
    setQuery('');setGalleryImages([]);setPanelStories([]);
    setSelectedCity(city);
    try {
      const data = await api.cities.get(city.id);
      if(active.current!==city.id)return;
      setPanelStories(data.recentStories);
      setGalleryImages(data.galleryImages);
      setSelectedCity(data.city);
    } catch {
      if(active.current===city.id)setPanelStories([]);
    }
  }, []);

  const handleClose = () => {active.current='';setSelectedCity(null)};

  const handleAddMemory = () => {
    if (selectedCity) {
      router.push(`/add?cityId=${selectedCity.id}`);
    }
  };

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden">
      <PalestineMap
        cities={cities}
        selectedCityId={selectedCity?.id}
        onCityClick={handleCityClick}
        className="absolute inset-0"
      />

      <header className={selectedCity?'atlas viewing':'atlas'}>
        <div className="signature"><svg width="36" height="42" viewBox="0 0 36 42" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 39V19Q3 8 18 2Q33 8 33 19V39ZM9 39V20Q9 12 18 8Q27 12 27 20V39M3 30L15 21L33 34M3 37L22 25L33 31"/><circle cx="19" cy="17" r="2"/></svg><span>Balad<em>Verse</em></span></div>
        <div className="caption">PALESTINE　 /　 فلسطين</div>
        <h1>Every city has<br/>a <i>story.</i></h1>
        <p>Find a place you remember, or discover it through someone else’s eyes.</p>
        <form onSubmit={e=>{e.preventDefault();const c=cities.find(c=>query.trim()&&[c.name,c.nameAr].some(x=>x?.toLowerCase().includes(query.trim().toLowerCase())));if(c)handleCityClick(c)}}>
        <input aria-label="Find a city" type="search" dir="auto" placeholder="Find a city · ابحث عن مدينة" value={query} onChange={e=>setQuery(e.target.value)}/>
        {query.trim() && <div className="matches">{cities.filter(c=>[c.name,c.nameAr].some(x=>x?.toLowerCase().includes(query.trim().toLowerCase()))).map(c=><button type="button" key={c.id} onClick={()=>handleCityClick(c)}>{c.name}<span>{c.nameAr}</span></button>)}<small>No matching city</small></div>}
        </form>
        {failed?<button onClick={()=>location.reload()}>Couldn’t load cities · Retry</button>:<div className="places">{['Hebron','Jerusalem','Jaffa'].map(name=>cities.find(c=>c.name===name)).map(c=>c&&<button key={c.id} onClick={()=>handleCityClick(c)}>{c.name}</button>)}</div>}
        <Link href="/explore">Explore {cities.length||''} cities　↗</Link>
      </header>
      {loading && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-balad-night/50">
          <div className="glass-card px-6 py-4 text-balad-accent animate-pulse">
            Loading cities...
          </div>
        </div>
      )}

      {selectedCity && (
        <>
          <div
            className="fixed inset-0 z-30 bg-black/40 md:hidden"
            onClick={handleClose}
          />
          <CityPanel
            city={selectedCity}
            stories={panelStories}
            galleryImages={galleryImages}
            onClose={handleClose}
            onAddMemory={handleAddMemory}
          />
        </>
      )}
    </div>
  );
}
