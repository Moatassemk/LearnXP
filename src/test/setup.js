import { afterEach, beforeEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { installFakeApi, resetFakeApi } from './fakeApi.js';

// Components talk to /api; tests get an in-memory server instead of the real one.
installFakeApi();

// Every test starts with empty storage, an empty address bar and a fresh fake server.
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); window.location.hash = ''; resetFakeApi(); });
afterEach(() => { cleanup(); });
