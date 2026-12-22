import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import * as Font from 'expo-font';

// The app's own fonts, chosen with its design when the app was created ({} = the system font).
// Their names are in Theme.typography.fontFamily.
export const FONT_FILES: Record<string, string> = {};
const BACKGROUND = '#FFFFFF';

/**
 * Wrap the whole app in it (App.tsx). Shows the plain background until the fonts are loaded, at most 3 s;
 * a font that cannot load leaves the system font in its place.
 */
export function AppFonts({ children }: { children: React.ReactNode }) {
  const names = Object.keys(FONT_FILES);
  const [ready, setReady] = useState(() => names.every((n) => Font.isLoaded(n)));
  useEffect(() => {
    if (ready) return undefined;
    let active = true;
    const done = () => { if (active) setReady(true); };
    const timer = setTimeout(done, 3000);
    Font.loadAsync(FONT_FILES).then(done, done);
    return () => { active = false; clearTimeout(timer); };
  }, []);
  if (!ready) return <View style={{ flex: 1, backgroundColor: BACKGROUND }} />;
  return <>{children}</>;
}

export default AppFonts;
