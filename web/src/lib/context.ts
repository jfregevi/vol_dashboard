import { createContext } from 'react';
import type { Thresholds } from '../types';

/** Verdict thresholds (from meta.json), used by popovers and text that mention them. */
export const ThresholdContext = createContext<Thresholds>({ low: 20, high: 80 });
