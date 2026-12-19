/**
 * Core type definitions for the Architecture Builder application
 * Defines interfaces for components, nodes, connections, and architecture management
 */

import { Node, Edge, NodeChange, EdgeChange, Connection } from 'reactflow';

// Base component configuration structure from JSON files
export interface ComponentConfiguration {
  component_type: string;
  icon: string;
  category: string;
  description: string;
  configurations: Record<string, unknown>;
  common_vulnerabilities?: string[];
}

// Component category for organizing in sidebar
export interface ComponentCategory {
  id: string;
  name: string;
  icon: string;
  components: ComponentConfiguration[];
}

// Custom node data structure
export interface CustomNodeData {
  id: string;
  type: string;
  component_type: string;
  name: string;
  icon: string;
  description: string;
  properties?: Record<string, unknown>;
  configurations?: Record<string, Record<string, unknown>>;
  category: string;
  configured?: boolean;
}

// Custom node type for React Flow - using Node as the base type structure
export type CustomNode = Node<CustomNodeData>;

// Enhanced connection configuration, as produced by the Enhanced Connection Modal.
export type EnhancedConnectionType =
  | 'database_query'
  | 'api_call'
  | 'file_transfer'
  | 'authentication_flow';

export interface AttackVectorFlag {
  vulnerable: boolean;
  method?: string;
  entry_points?: string[];
  restricted_paths?: string[];
}

export interface EnhancedConnectionConfig {
  connection_type: EnhancedConnectionType;
  protocol?: string;
  security_configuration: {
    encryption: {
      enabled: boolean;
      method: string;
    };
    authentication: {
      required: boolean;
      methods: string[];
    };
    access_control: {
      restrictions: string[];
      policies: string[];
    };
  };
  database_operations?: {
    allowed_operations: string[];
    sensitive_data: string[];
    parameterized_queries: boolean;
    query_examples: string[];
  };
  api_endpoints?: {
    public: Array<{
      path: string;
      method: string;
      requires_privilege: string;
      authorization_checks: boolean;
      data_returned: string[];
      vulnerability?: string;
    }>;
  };
  file_transfer_details?: {
    file_types: string[];
    max_size_mb: number;
    antivirus_scanning: boolean;
    path_restrictions: boolean;
  };
  auth_flow_config?: {
    password_policy: {
      min_length: number;
      complexity_required: boolean;
    };
    multi_factor: {
      enabled: boolean;
      methods: string[];
    };
    session_management: {
      session_timeout: string;
      concurrent_sessions: number;
    };
  };
  properties: {
    attack_vectors: Record<string, AttackVectorFlag>;
  };
}

// Custom edge data for connections (enhanced)
export interface CustomEdgeData {
  id: string;
  type: string;
  properties?: Record<string, unknown>;
  protocol?: string;
  encrypted?: boolean;
  bandwidth?: string;
  // Enhanced configuration
  enhanced_config?: EnhancedConnectionConfig;
}

// Custom edge type for React Flow - using Edge as the base type structure
export type CustomEdge = Edge<CustomEdgeData>;

// Network zone definition
export interface NetworkZone {
  zone_id: string;
  name: string;
  trust_level: 'low' | 'medium' | 'high';
  internet_facing: boolean;
  color?: string;
  /** Zone kind from the catalog (dmz, private_subnet, region...) when drawn as a frame */
  kind?: string;
  /** 0 untrusted ... 4 restricted; null for location frames */
  trust?: number | null;
  /** Frame position and size on the canvas */
  bounds?: { x: number; y: number; width: number; height: number };
  /** Ids of the components inside the frame */
  components?: string[];
}

// Architecture metadata
export interface ArchitectureMetadata {
  company_name: string;
  architecture_type: string;
  created_at: string;
  updated_at?: string;
  security_level: 'low' | 'medium' | 'high';
  description?: string;
}

// Complete architecture structure (matching reference architecture.json)
export interface Architecture {
  metadata: ArchitectureMetadata;
  nodes: ArchitectureNode[];
  connections: ArchitectureConnection[];
  network_zones: NetworkZone[];
}

// Architecture node (different from React Flow node - for storage)
export interface ArchitectureNode {
  id: string;
  type: string;
  name: string;
  category?: string;
  properties: Record<string, unknown>;
  position: {
    x: number;
    y: number;
    zone?: string;
  };
}

// Architecture connection (different from React Flow edge - for storage)
export interface ArchitectureConnection {
  id: string;
  source: string;
  target: string;
  type: string;
  properties?: Record<string, unknown>;
  // Enhanced configuration for detailed connection analysis
  enhanced_config?: EnhancedConnectionConfig;
}

// Drag and drop types
export interface DragItem {
  type: 'component';
  componentType: string;
  componentConfig: ComponentConfiguration;
}

// Component configuration form field
export interface ConfigField {
  key: string;
  label: string;
  type: 'string' | 'number' | 'boolean' | 'select' | 'array';
  options?: string[] | number[];
  required?: boolean;
  description?: string;
}

// Component configuration form section
export interface ConfigSection {
  title: string;
  fields: ConfigField[];
}

// Flow state management
export interface FlowState {
  nodes: CustomNode[];
  edges: CustomEdge[];
  selectedNode: CustomNode | null;
  selectedEdge: CustomEdge | null;
  isConfigModalOpen: boolean;
  isDirty: boolean;
}

// Application state
export interface AppState {
  components: ComponentCategory[];
  flow: FlowState;
  currentArchitecture: Architecture | null;
  savedArchitectures: Architecture[];
}

// Event handlers
export interface FlowEventHandlers {
  onNodesChange: (changes: NodeChange[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  onConnect: (connection: Connection) => void;
  onNodeClick: (event: React.MouseEvent, node: CustomNode) => void;
  onEdgeClick: (event: React.MouseEvent, edge: CustomEdge) => void;
  onDrop: (event: React.DragEvent) => void;
  onDragOver: (event: React.DragEvent) => void;
}

// Storage operations
export interface StorageOperations {
  saveToLocalStorage: (architecture: Architecture) => void;
  loadFromLocalStorage: (architectureId: string) => Architecture | null;
  exportToFile: (architecture: Architecture) => void;
  importFromFile: (file: File) => Promise<Architecture>;
  listSavedArchitectures: () => Architecture[];
  deleteArchitecture: (architectureId: string) => void;
}

// Utility types
export type ComponentType = 
  | 'web_server' 
  | 'database' 
  | 'firewall' 
  | 'user_workstation' 
  | 'api_gateway' 
  | 'cache_server' 
  | 'file_storage'
  | string; // Allow for dynamic component types

export type SecurityLevel = 'low' | 'medium' | 'high';
export type TrustLevel = 'low' | 'medium' | 'high';

// Error types
export interface ArchitectureError {
  type: 'validation' | 'storage' | 'network' | 'component';
  message: string;
  nodeId?: string;
  edgeId?: string;
}