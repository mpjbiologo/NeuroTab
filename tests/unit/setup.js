// Ambiente dos testes de unidade: um chrome.* falso em memória e interface em português.
import { setLang } from '../../src/lib/i18n.js';

export const memory = {};
export const sessionMemory = {}; // chrome.storage.session (0.9.7.9)
export function resetStorage(init = {}) {
  for (const k of Object.keys(memory)) delete memory[k];
  for (const k of Object.keys(sessionMemory)) delete sessionMemory[k];
  Object.assign(memory, structuredClone(init));
}

const pickFrom = (mem) => (keys) => {
  if (keys == null) return structuredClone(mem);
  const list = Array.isArray(keys) ? keys : typeof keys === 'string' ? [keys] : Object.keys(keys);
  return Object.fromEntries(list.filter((k) => k in mem).map((k) => [k, structuredClone(mem[k])]));
};
const pick = pickFrom(memory);
const area = (mem) => ({
  get: async (keys) => pickFrom(mem)(keys),
  set: async (obj) => { Object.assign(mem, structuredClone(obj)); },
  remove: async (keys) => { for (const k of [].concat(keys)) delete mem[k]; },
});

globalThis.chrome = {
  storage: {
    local: {
      get: async (keys) => pick(keys),
      set: async (obj) => { Object.assign(memory, structuredClone(obj)); },
      remove: async (keys) => { for (const k of [].concat(keys)) delete memory[k]; },
    },
    session: area(sessionMemory),
    onChanged: { addListener() {} },
  },
  runtime: { sendMessage: async () => {}, getManifest: () => ({ version: '0.0.0' }), getURL: (p) => 'chrome-extension://test/' + p },
  alarms: { create() {}, clear: async () => true, get: async () => null },
  permissions: { contains: async () => true, request: async () => true, remove: async () => true, getAll: async () => ({ origins: [] }) },
};

setLang('pt-BR');
