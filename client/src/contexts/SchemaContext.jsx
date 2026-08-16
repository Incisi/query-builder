import { createContext, useContext, useState, useCallback } from 'react';
import api from '../services/api';

const SchemaContext = createContext(null);

export function SchemaProvider({ children }) {
  const [schemaList, setSchemaList] = useState([]);
  const [activeSchema, setActiveSchema] = useState(null);
  const [tables, setTables] = useState([]);
  const [engine, setEngine] = useState('sqlserver');
  const [schemaHash, setSchemaHash] = useState('');
  const [loadingSchema, setLoadingSchema] = useState(false);

  const fetchSchemaList = useCallback(async () => {
    try {
      const { data } = await api.get('/schemas');
      setSchemaList(data);
      return data;
    } catch { return []; }
  }, []);

  const loadSchema = useCallback(async (id) => {
    setLoadingSchema(true);
    try {
      const { data } = await api.get(`/schemas/${id}`);
      setActiveSchema({ id: data.id, name: data.name, engine: data.engine });
      setTables(data.tables || []);
      setEngine(data.engine || 'sqlserver');
      setSchemaHash(data.hash || '');
      return data;
    } catch (err) {
      console.error('Error loading schema:', err);
      return null;
    } finally {
      setLoadingSchema(false);
    }
  }, []);

  const stats = {
    tableCount: tables.length,
    columnCount: tables.reduce((acc, t) => acc + (t.Colunas?.length || 0), 0),
  };

  return (
    <SchemaContext.Provider value={{
      schemaList, fetchSchemaList,
      activeSchema, loadSchema, loadingSchema,
      tables, engine, schemaHash, stats
    }}>
      {children}
    </SchemaContext.Provider>
  );
}

export function useSchema() {
  const ctx = useContext(SchemaContext);
  if (!ctx) throw new Error('useSchema must be inside SchemaProvider');
  return ctx;
}
