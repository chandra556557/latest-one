// In-memory database implementation to replace SQLite for faster Docker builds
// This provides the same API as the SQLite database service but stores data in memory

let memoryDb = {
  test_suites: new Map(),
  test_cases: new Map(),
  test_steps: new Map(),
  executions: new Map(),
  ai_elements: new Map(),
  ai_strategies: new Map(),
  ai_healing_logs: new Map()
};

let initialized = false;

export async function initializeDatabase() {
  if (initialized) {
    return getDb();
  }

  console.log('Connected to the in-memory database.');
  initialized = true;
  return getDb();
}

export function getDb() {
  return {
    // Simulate SQLite's get method
    async get(query, params = []) {
      // Handle schema queries
      if (query.includes('sqlite_master')) {
        return { sql: 'CREATE TABLE executions (id TEXT PRIMARY KEY, suite_id TEXT, status TEXT NOT NULL, startTime TEXT NOT NULL, endTime TEXT, duration INTEGER, summary TEXT, reportUrl TEXT)' };
      }
      
      // Handle count queries
      if (query.includes('COUNT(*)')) {
        const tableName = extractTableName(query);
        const table = memoryDb[tableName];
        return { count: table ? table.size : 0 };
      }
      
      // Handle SELECT queries
      const tableName = extractTableName(query);
      const table = memoryDb[tableName];
      
      if (!table) return null;
      
      // Simple implementation - return first matching record
      for (const [id, record] of table) {
        if (params.length === 0 || record.id === params[0]) {
          return record;
        }
      }
      
      return null;
    },

    // Simulate SQLite's all method
    async all(query, params = []) {
      const tableName = extractTableName(query);
      const table = memoryDb[tableName];
      
      if (!table) return [];
      
      return Array.from(table.values());
    },

    // Simulate SQLite's run method
    async run(query, params = []) {
      // Handle INSERT queries
      if (query.includes('INSERT')) {
        const tableName = extractTableName(query);
        const table = memoryDb[tableName];
        
        if (table && params.length > 0) {
          const id = params[0] || generateId();
          const record = createRecordFromParams(tableName, params);
          table.set(id, record);
        }
        
        return { lastID: params[0] || generateId(), changes: 1 };
      }
      
      // Handle UPDATE queries
      if (query.includes('UPDATE')) {
        const tableName = extractTableName(query);
        const table = memoryDb[tableName];
        
        if (table && params.length > 0) {
          const id = params[params.length - 1]; // Assuming ID is last param
          if (table.has(id)) {
            const existing = table.get(id);
            const updated = { ...existing, ...createRecordFromParams(tableName, params) };
            table.set(id, updated);
            return { changes: 1 };
          }
        }
        
        return { changes: 0 };
      }
      
      // Handle DELETE queries
      if (query.includes('DELETE')) {
        const tableName = extractTableName(query);
        const table = memoryDb[tableName];
        
        if (table && params.length > 0) {
          const deleted = table.delete(params[0]);
          return { changes: deleted ? 1 : 0 };
        }
        
        return { changes: 0 };
      }
      
      return { changes: 0 };
    },

    // Simulate SQLite's exec method
    async exec(query) {
      // Handle CREATE TABLE, DROP TABLE, etc.
      console.log('Executing SQL:', query);
      return true;
    },

    // Simulate SQLite's close method
    async close() {
      console.log('In-memory database connection closed');
    }
  };
}

// Helper functions
function extractTableName(query) {
  const match = query.match(/(?:FROM|INTO|UPDATE)\s+(\w+)/i);
  return match ? match[1] : 'unknown';
}

function generateId() {
  return Date.now().toString() + Math.random().toString(36).substr(2, 9);
}

function createRecordFromParams(tableName, params) {
  // Simple mapping based on common table structures
  switch (tableName) {
    case 'test_suites':
      return {
        id: params[0],
        name: params[1],
        description: params[2],
        tags: params[3],
        createdAt: params[4],
        updatedAt: params[5]
      };
    case 'test_cases':
      return {
        id: params[0],
        suite_id: params[1],
        name: params[2],
        url: params[3],
        browser: params[4]
      };
    case 'executions':
      return {
        id: params[0],
        suite_id: params[1],
        status: params[2],
        startTime: params[3],
        endTime: params[4],
        duration: params[5],
        summary: params[6],
        reportUrl: params[7]
      };
    default:
      return { id: params[0] };
  }
}

// Export additional utility functions
export function clearDatabase() {
  for (const table of Object.values(memoryDb)) {
    table.clear();
  }
}

export function getDatabaseStats() {
  const stats = {};
  for (const [tableName, table] of Object.entries(memoryDb)) {
    stats[tableName] = table.size;
  }
  return stats;
}