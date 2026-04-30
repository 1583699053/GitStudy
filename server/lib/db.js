// Database abstraction layer
import { createJsonDB } from './db-json.js';
import { createMemoryDB } from './db-memory.js';

const useDatabase = process.env.USE_DATABASE !== 'false';

export const db = useDatabase ? createJsonDB() : createMemoryDB();
