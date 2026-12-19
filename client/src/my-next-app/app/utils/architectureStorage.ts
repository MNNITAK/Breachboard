/**
 * Architecture Storage Utilities
 * Handles saving, loading, and managing architecture files
 * Supports both localStorage and file system operations
 */

import { useMemo } from 'react';
import { Architecture, ArchitectureMetadata, CustomNode, CustomEdge } from '../types';
import { assignZones, isZoneNode, networkZones, withZoneProperties, zoneNodesFromNetworkZones, zonesFirst } from './zones';

/**
 * Local Storage Keys
 */
const STORAGE_KEYS = {
  ARCHITECTURES: 'insightx_architectures',
  CURRENT_ARCHITECTURE: 'insightx_current_architecture',
  ARCHITECTURE_LIST: 'insightx_architecture_list'
} as const;

/**
 * Architecture Storage Manager
 */
export class ArchitectureStorage {
  private static instance: ArchitectureStorage;

  private constructor() {}

  public static getInstance(): ArchitectureStorage {
    if (!ArchitectureStorage.instance) {
      ArchitectureStorage.instance = new ArchitectureStorage();
    }
    return ArchitectureStorage.instance;
  }

  /**
   * Convert React Flow nodes and edges to architecture format
   */
  public convertFlowToArchitecture(
    nodes: CustomNode[],
    edges: CustomEdge[],
    metadata?: Partial<ArchitectureMetadata>
  ): Architecture {
    const now = new Date().toISOString();
    
    const architectureMetadata: ArchitectureMetadata = {
      company_name: metadata?.company_name || 'New Company',
      architecture_type: metadata?.architecture_type || 'Custom Architecture',
      created_at: metadata?.created_at || now,
      updated_at: now,
      security_level: metadata?.security_level || 'medium',
      description: metadata?.description || 'Architecture created with InsightX'
    };

    // Convert nodes. Zone frames are stored in network_zones, not as components.
    const zoneAssignments = assignZones(nodes);
    const architectureNodes = nodes.filter(node => !isZoneNode(node)).map(node => {
      const properties = withZoneProperties(node.data.properties, zoneAssignments.get(node.id));
      return {
        id: node.id,
        type: node.data.type,
        name: node.data.name,
        properties: {
          ...properties,
          icon: node.data.icon,
          description: node.data.description,
          category: node.data.category,
          configured: node.data.configured
        },
        position: {
          x: node.position.x,
          y: node.position.y,
          zone: typeof properties.zone === 'string' ? properties.zone : 'default'
        }
      };
    });

    // Convert edges with enhanced configurations
    const architectureConnections = edges.map(edge => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: edge.data?.type || 'network',
      properties: edge.data?.properties || {},
      // Include enhanced configuration if available
      enhanced_config: edge.data?.enhanced_config || undefined
    }));

    // Zone frames drawn on the canvas, with their bounds and members
    const networkZoneList = networkZones(nodes);

    return {
      metadata: architectureMetadata,
      nodes: architectureNodes,
      connections: architectureConnections,
      network_zones: networkZoneList
    };
  }

  /**
   * Convert architecture format to React Flow nodes and edges
   */
  public convertArchitectureToFlow(architecture: Architecture): {
    nodes: CustomNode[];
    edges: CustomEdge[];
  } {
    // Convert nodes
    const text = (value: unknown, fallback: string) =>
      typeof value === 'string' && value ? value : fallback;

    const nodes: CustomNode[] = architecture.nodes.map(node => {
      // Display fields are stored alongside the user's properties on save; split them back out
      const { icon, description, category, configured, ...properties } = node.properties;
      return {
        id: node.id,
        type: 'custom',
        position: { x: node.position.x, y: node.position.y },
        data: {
          id: node.id,
          type: node.type,
          component_type: node.type,
          name: node.name,
          icon: text(icon, '📦'),
          description: text(description, ''),
          category: text(category, 'general'),
          properties,
          configured: configured === true
        }
      };
    });

    // Convert edges with enhanced configurations
    const edges: CustomEdge[] = architecture.connections.map(connection => ({
      id: connection.id,
      source: connection.source,
      target: connection.target,
      type: 'smoothstep',
      data: {
        id: connection.id,
        type: connection.type,
        properties: connection.properties,
        // Include enhanced configuration if available
        enhanced_config: connection.enhanced_config
      }
    }));

    return { nodes: zonesFirst([...zoneNodesFromNetworkZones(architecture.network_zones), ...nodes]), edges };
  }

  /**
   * Save architecture to localStorage
   */
  public saveToLocalStorage(architecture: Architecture): string {
    try {
      // Check if we're in the browser environment
      if (typeof window === 'undefined') {
        throw new Error('localStorage not available in server environment');
      }
      
      const architectureId = this.generateArchitectureId(architecture);
      const architecturesData = this.getArchitecturesFromStorage();
      
      // Update or add architecture
      architecturesData[architectureId] = architecture;
      
      // Best effort: mirror to the database when persistence is configured
      void this.saveToDatabase(architecture);

      // Save to localStorage
      localStorage.setItem(STORAGE_KEYS.ARCHITECTURES, JSON.stringify(architecturesData));
      
      // Update architecture list
      this.updateArchitectureList(architectureId, architecture.metadata);
      
      return architectureId;
    } catch (error) {
      console.error('Failed to save architecture to localStorage:', error);
      throw new Error('Failed to save architecture');
    }
  }

  /**
   * Load architecture from localStorage
   */
  public loadFromLocalStorage(architectureId: string): Architecture | null {
    try {
      // Check if we're in the browser environment
      if (typeof window === 'undefined') {
        return null;
      }
      
      const architecturesData = this.getArchitecturesFromStorage();
      return architecturesData[architectureId] || null;
    } catch (error) {
      console.error('Failed to load architecture from localStorage:', error);
      return null;
    }
  }

  /**
   * Get all saved architectures metadata
   */
  public listSavedArchitectures(): Array<{ id: string; metadata: ArchitectureMetadata }> {
    try {
      // Check if we're in the browser environment
      if (typeof window === 'undefined') {
        return [];
      }
      
      const listData = localStorage.getItem(STORAGE_KEYS.ARCHITECTURE_LIST);
      return listData ? JSON.parse(listData) : [];
    } catch (error) {
      console.error('Failed to list architectures:', error);
      return [];
    }
  }


  /**
   * Delete architecture from localStorage
   */
  public deleteArchitecture(architectureId: string): boolean {
    try {
      // Check if we're in the browser environment
      if (typeof window === 'undefined') {
        return false;
      }
      
      const architecturesData = this.getArchitecturesFromStorage();
      delete architecturesData[architectureId];
      
      localStorage.setItem(STORAGE_KEYS.ARCHITECTURES, JSON.stringify(architecturesData));
      
      // Update architecture list
      const list = this.listSavedArchitectures().filter(item => item.id !== architectureId);
      localStorage.setItem(STORAGE_KEYS.ARCHITECTURE_LIST, JSON.stringify(list));
      
      return true;
    } catch (error) {
      console.error('Failed to delete architecture:', error);
      return false;
    }
  }

  /**
   * Export architecture to JSON file
   */
  public exportToFile(architecture: Architecture, filename?: string): void {
    try {
      const jsonData = JSON.stringify(architecture, null, 2);
      const blob = new Blob([jsonData], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      link.href = url;
      link.download = filename || `architecture_${architecture.metadata.company_name}_${Date.now()}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to export architecture:', error);
      throw new Error('Failed to export architecture');
    }
  }

  /**
   * Import architecture from JSON file
   */
  public async importFromFile(file: File): Promise<Architecture> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      
      reader.onload = (event) => {
        try {
          const jsonData = event.target?.result as string;
          const architecture: Architecture = JSON.parse(jsonData);
          
          // Validate architecture structure
          if (this.validateArchitecture(architecture)) {
            resolve(architecture);
          } else {
            reject(new Error('Invalid architecture file format'));
          }
        } catch {
          reject(new Error('Failed to parse architecture file'));
        }
      };
      
      reader.onerror = () => {
        reject(new Error('Failed to read file'));
      };
      
      reader.readAsText(file);
    });
  }

  /**
   * Save current work to localStorage (auto-save)
   */
  public autoSave(nodes: CustomNode[], edges: CustomEdge[], metadata?: Partial<ArchitectureMetadata>): void {
    try {
      // Check if we're in the browser environment
      if (typeof window === 'undefined') {
        return;
      }
      
      const architecture = this.convertFlowToArchitecture(nodes, edges, metadata);
      localStorage.setItem(STORAGE_KEYS.CURRENT_ARCHITECTURE, JSON.stringify(architecture));
    } catch (error) {
      console.warn('Auto-save failed:', error);
    }
  }

  /**
   * Load current work from localStorage (auto-save recovery)
   */
  public loadAutoSave(): { nodes: CustomNode[]; edges: CustomEdge[] } | null {
    try {
      // Check if we're in the browser environment
      if (typeof window === 'undefined') {
        return null;
      }
      
      const data = localStorage.getItem(STORAGE_KEYS.CURRENT_ARCHITECTURE);
      if (data) {
        const architecture: Architecture = JSON.parse(data);
        return this.convertArchitectureToFlow(architecture);
      }
      return null;
    } catch (error) {
      console.warn('Failed to load auto-save:', error);
      return null;
    }
  }

  /**
   * Clear auto-save data
   */
  public clearAutoSave(): void {
    // Check if we're in the browser environment
    if (typeof window === 'undefined') {
      return;
    }
    
    localStorage.removeItem(STORAGE_KEYS.CURRENT_ARCHITECTURE);
  }

  // Private helper methods

  private getArchitecturesFromStorage(): Record<string, Architecture> {
    try {
      // Check if we're in the browser environment
      if (typeof window === 'undefined') {
        return {};
      }
      
      const data = localStorage.getItem(STORAGE_KEYS.ARCHITECTURES);
      return data ? JSON.parse(data) : {};
    } catch (error) {
      console.error('Failed to parse architectures from storage:', error);
      return {};
    }
  }

  private generateArchitectureId(architecture: Architecture): string {
    // Generate ID based on company name and timestamp
    const cleanName = architecture.metadata.company_name
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_');
    const timestamp = Date.now();
    return `${cleanName}_${timestamp}`;
  }

  private updateArchitectureList(id: string, metadata: ArchitectureMetadata): void {
    // Check if we're in the browser environment
    if (typeof window === 'undefined') {
      return;
    }
    
    const list = this.listSavedArchitectures();
    const existingIndex = list.findIndex(item => item.id === id);
    
    const item = { id, metadata };
    
    if (existingIndex >= 0) {
      list[existingIndex] = item;
    } else {
      list.push(item);
    }
    
    localStorage.setItem(STORAGE_KEYS.ARCHITECTURE_LIST, JSON.stringify(list));
  }

  private validateArchitecture(architecture: unknown): architecture is Architecture {
    if (!architecture || typeof architecture !== 'object') return false;
    const candidate = architecture as Record<string, unknown>;
    return (
      typeof candidate.metadata === 'object' &&
      candidate.metadata !== null &&
      Array.isArray(candidate.nodes) &&
      Array.isArray(candidate.connections) &&
      Array.isArray(candidate.network_zones)
    );
  }

  /**
   * Mirror a saved architecture to the optional database through the API.
   * Resolves to false when persistence is off or the save fails; the browser
   * copy is the source of truth either way.
   */
  private async saveToDatabase(architecture: Architecture): Promise<boolean> {
    try {
      const response = await fetch('/api/architectures', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          architecture_data: architecture,
          trigger_info: { trigger_type: 'manual_save' }
        }),
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}

/**
 * Utility function to get the storage instance
 */
export const getArchitectureStorage = (): ArchitectureStorage => {
  return ArchitectureStorage.getInstance();
};

/**
 * Hook for React components to use architecture storage
 */
export const useArchitectureStorage = () => {
  // Memoised so callers can list it as a hook dependency without re-running on every render
  return useMemo(() => {
    const storage = ArchitectureStorage.getInstance();
    return {
      save: (architecture: Architecture) => storage.saveToLocalStorage(architecture),
      load: (id: string) => storage.loadFromLocalStorage(id),
      list: () => storage.listSavedArchitectures(),
      delete: (id: string) => storage.deleteArchitecture(id),
      exportToFile: (architecture: Architecture, filename?: string) =>
        storage.exportToFile(architecture, filename),
      importFromFile: (file: File) => storage.importFromFile(file),
      convertFlowToArchitecture: (nodes: CustomNode[], edges: CustomEdge[], metadata?: Partial<ArchitectureMetadata>) =>
        storage.convertFlowToArchitecture(nodes, edges, metadata),
      convertArchitectureToFlow: (architecture: Architecture) =>
        storage.convertArchitectureToFlow(architecture),
      autoSave: (nodes: CustomNode[], edges: CustomEdge[], metadata?: Partial<ArchitectureMetadata>) =>
        storage.autoSave(nodes, edges, metadata),
      loadAutoSave: () => storage.loadAutoSave(),
      clearAutoSave: () => storage.clearAutoSave()
    };
  }, []);
};
