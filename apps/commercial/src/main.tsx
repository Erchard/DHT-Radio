import { createRoot } from 'react-dom/client';
import { RadioApp } from '@axycode/radio-core';
import '@axycode/radio-core/styles.css';
import { commercialRuntime } from './runtime';

createRoot(document.getElementById('root')!).render(<RadioApp runtime={commercialRuntime} />);
