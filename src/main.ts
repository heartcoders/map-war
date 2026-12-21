import './styles/app.css';
import './styles/elements.css';
import './ui/modal.ts';
import './ui/app.ts';
import { bus } from './bus.ts';
import * as battle from './run/battle.ts';
import { S, opt, view } from './state.ts';

document.body.append(document.createElement('kk-app'));

// Nur in der Entwicklung: Zustand für Tests und Konsole erreichbar machen.
if (process.env.NODE_ENV !== 'production') Object.assign(window, { __kk: { S, opt, view, bus, battle } });
