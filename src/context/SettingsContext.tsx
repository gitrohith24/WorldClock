import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { CITIES } from '../data/cities';
import type { AppSettings, City } from '../types';

const STORAGE_KEY = 'chronosphere_settings_v1';
const CUSTOM_CITIES_KEY = 'worldclock_custom_cities_v1';

const DEFAULT_SETTINGS: AppSettings = {
  favoriteCityIds: [
    'bengaluru',
    'new-york',
    'london',
    'tokyo',
    'dubai',
    'sydney',
  ],
  homeCityId: 'bengaluru',
  use24Hour: false,
  showSeconds: true,
  showAnalogClocks: true,
  theme: 'dark',
  workStartHour: 9,
  workEndHour: 17,
  firstDayOfWeek: 'monday',
};

interface SettingsContextValue {
  settings: AppSettings;
  resolvedTheme: 'dark' | 'light';
  customCities: City[];
  allCities: City[];
  findCityById: (id: string) => City | undefined;
  addCustomCity: (city: Omit<City, 'id' | 'isCustom'>) => City;
  removeCustomCity: (cityId: string) => void;
  toggleFavoriteCity: (cityId: string) => void;
  moveFavoriteCity: (cityId: string, direction: 'up' | 'down') => void;
  setHomeCity: (cityId: string) => void;
  updateSettings: (partial: Partial<AppSettings>) => void;
  resetSettings: () => void;
  clearAllSavedData: () => void;
}

const SettingsContext = createContext<SettingsContextValue | undefined>(
  undefined
);

function getSystemTheme(): 'dark' | 'light' {
  if (typeof window === 'undefined') return 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
      }
    } catch {
      // Fallback to defaults
    }
    return DEFAULT_SETTINGS;
  });

  const [customCities, setCustomCities] = useState<City[]>(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_CITIES_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage read errors
    }
    return [];
  });

  const [systemTheme, setSystemTheme] = useState<'dark' | 'light'>(
    getSystemTheme
  );

  // Listen for OS light/dark theme changes when theme === 'system'
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () =>
      setSystemTheme(media.matches ? 'dark' : 'light');
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  const resolvedTheme: 'dark' | 'light' = useMemo(() => {
    if (settings.theme === 'system') return systemTheme;
    if (settings.theme === 'light') return 'light';
    return 'dark';
  }, [settings.theme, systemTheme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }

    const root = document.documentElement;
    root.classList.remove('dark', 'light', 'midnight');
    root.classList.add(resolvedTheme);
    root.dataset.theme = resolvedTheme;

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        resolvedTheme === 'dark' ? '#101827' : '#F4F7FB'
      );
    }
  }, [settings, resolvedTheme]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_CITIES_KEY, JSON.stringify(customCities));
    } catch {
      // Ignore storage quota errors
    }
  }, [customCities]);

  const allCities = useMemo(
    () => [...customCities, ...CITIES],
    [customCities]
  );

  const findCityById = useCallback(
    (id: string) => allCities.find((c) => c.id === id),
    [allCities]
  );

  const addCustomCity = useCallback(
    (cityInput: Omit<City, 'id' | 'isCustom'>): City => {
      const slug = cityInput.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      const newCity: City = {
        ...cityInput,
        id: `custom-${slug || 'city'}-${Date.now().toString(36)}`,
        isCustom: true,
        tier: 1,
      };
      setCustomCities((prev) => [newCity, ...prev]);
      setSettings((prev) => ({
        ...prev,
        favoriteCityIds: [newCity.id, ...prev.favoriteCityIds],
      }));
      return newCity;
    },
    []
  );

  const removeCustomCity = useCallback((cityId: string) => {
    setCustomCities((prev) => prev.filter((c) => c.id !== cityId));
    setSettings((prev) => ({
      ...prev,
      favoriteCityIds: prev.favoriteCityIds.filter((id) => id !== cityId),
      homeCityId: prev.homeCityId === cityId ? 'bengaluru' : prev.homeCityId,
    }));
  }, []);

  const toggleFavoriteCity = useCallback((cityId: string) => {
    setSettings((prev) => {
      const exists = prev.favoriteCityIds.includes(cityId);
      const updated = exists
        ? prev.favoriteCityIds.filter((id) => id !== cityId)
        : [...prev.favoriteCityIds, cityId];
      return { ...prev, favoriteCityIds: updated };
    });
  }, []);

  const moveFavoriteCity = useCallback(
    (cityId: string, direction: 'up' | 'down') => {
      setSettings((prev) => {
        const list = [...prev.favoriteCityIds];
        const idx = list.indexOf(cityId);
        if (idx === -1) return prev;
        const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (swapIdx < 0 || swapIdx >= list.length) return prev;
        const temp = list[idx];
        list[idx] = list[swapIdx];
        list[swapIdx] = temp;
        return { ...prev, favoriteCityIds: list };
      });
    },
    []
  );

  const setHomeCity = useCallback((cityId: string) => {
    setSettings((prev) => ({
      ...prev,
      homeCityId: cityId,
      favoriteCityIds: prev.favoriteCityIds.includes(cityId)
        ? prev.favoriteCityIds
        : [cityId, ...prev.favoriteCityIds],
    }));
  }, []);

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const clearAllSavedData = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(CUSTOM_CITIES_KEY);
      localStorage.removeItem('chronosphere_alarms_v1');
      localStorage.removeItem('worldclock_team_v1');
      localStorage.removeItem('worldclock_trips_v1');
      localStorage.removeItem('worldclock_saved_meetings_v1');
    } catch {
      // Ignore storage errors
    }
    setCustomCities([]);
    setSettings(DEFAULT_SETTINGS);
  }, []);

  return (
    <SettingsContext.Provider
      value={{
        settings,
        resolvedTheme,
        customCities,
        allCities,
        findCityById,
        addCustomCity,
        removeCustomCity,
        toggleFavoriteCity,
        moveFavoriteCity,
        setHomeCity,
        updateSettings,
        resetSettings,
        clearAllSavedData,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
};

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error('useSettings must be used inside a SettingsProvider');
  }
  return ctx;
}