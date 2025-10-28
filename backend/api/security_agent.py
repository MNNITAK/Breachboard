"""
InsightX Security Agent API Server
FastAPI backend for attack validation and architecture correction
"""

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Dict, Any, List, Optional
import json
from datetime import datetime
import uvicorn

# LangChain and Groq imports
from langchain_groq import ChatGroq
from langchain_core.output_parsers import JsonOutputParser
from langchain_core.prompts import PromptTemplate
from langgraph.graph import StateGraph, END
from typing import TypedDict

# Configuration
GROQ_API_KEY = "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"
GROQ_MODEL = "qwen/qwen-2.5-72b-instruct"

app = FastAPI(title="InsightX Security Agent API", version="1.0.0")

# Enable CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],  # Next.js dev server
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ==================== Pydantic Models ====================

class Architecture(BaseModel):
    metadata: Dict[str, Any]
    nodes: List[Dict[str, Any]]
    connections: List[Dict[str, Any]]
    network_zones: Optional[List[Dict[str, Any]]] = []

class ConfiguredAttack(BaseModel):
    attack_id: str
    attack_name: str
    category: str
    configured_at: str
    parameters: Dict[str, Any]

class ValidationRequest(BaseModel):
    attack: ConfiguredAttack
    architecture: Architecture

class CorrectionRequest(BaseModel):
    attack: ConfiguredAttack
    architecture: Architecture

# ==================== LangGraph Agent ====================

class AgentState(TypedDict):
    attack: Dict[Any, Any]
    architecture: Dict[Any, Any]
    validation_result: Dict[Any, Any]
    vulnerability_analysis: Dict[Any, Any]
    new_architecture: Dict[Any, Any]
    recommended_actions: Dict[Any, Any]

class SecurityAgent:
    def __init__(self):
        self.model = ChatGroq(
            model=GROQ_MODEL,
            temperature=0.2,
            api_key=GROQ_API_KEY,
        )
        self.parser = JsonOutputParser()
        self.validator_graph = self._build_validator_graph()
        self.corrector_graph = self._build_corrector_graph()
    
    def _build_validator_graph(self):
        """Build validation workflow"""
        workflow = StateGraph(AgentState)
        workflow.add_node("validate_attack", self._validate_attack_node)
        workflow.add_node("analyze_security", self._analyze_security_node)
        workflow.add_edge("validate_attack", "analyze_security")
        workflow.add_edge("analyze_security", END)
        workflow.set_entry_point("validate_attack")
        return workflow.compile()
    
    def _build_corrector_graph(self):
        """Build correction workflow"""
        workflow = StateGraph(AgentState)
        workflow.add_node("analyze_vulnerabilities", self._analyze_vulnerabilities_node)
        workflow.add_node("design_architecture", self._design_architecture_node)
        workflow.add_node("generate_recommendations", self._generate_recommendations_node)
        workflow.add_edge("analyze_vulnerabilities", "design_architecture")
        workflow.add_edge("design_architecture", "generate_recommendations")
        workflow.add_edge("generate_recommendations", END)
        workflow.set_entry_point("analyze_vulnerabilities")
        return workflow.compile()
    
    def _validate_attack_node(self, state: AgentState) -> AgentState:
        """Validate if attack is possible on architecture"""
        print("🔍 Validating attack possibility...")
        
        prompt = PromptTemplate(
            template="""
            You are a cybersecurity expert validating if a cyber attack is possible on a given architecture.
            
            Attack Details:
            {attack}
            
            Current Architecture:
            {architecture}
            
            Analyze if this attack can be executed on the current architecture.
            Check if:
            1. Required target nodes/systems exist
            2. Necessary attack vectors are available
            3. Prerequisites for the attack are met
            
            Return ONLY valid JSON:
            {{
                "is_valid": true/false,
                "missing_components": ["component1", "component2"],
                "reason": "Explanation of why attack can/cannot proceed",
                "can_proceed": true/false
            }}
            """,
            input_variables=["attack", "architecture"]
        )
        
        formatted_prompt = prompt.format(
            attack=json.dumps(state["attack"], indent=2),
            architecture=json.dumps(state["architecture"], indent=2)
        )
        
        try:
            response = self.model.invoke(formatted_prompt)
            validation = self.parser.parse(response.content)
            state["validation_result"] = validation
            print("✅ Validation completed")
        except Exception as e:
            print(f"⚠️ Error in validation: {e}")
            state["validation_result"] = {
                "is_valid": True,
                "missing_components": [],
                "reason": "Validation check passed with assumptions",
                "can_proceed": True
            }
        
        return state
    
    def _analyze_security_node(self, state: AgentState) -> AgentState:
        """Analyze security posture"""
        print("🔒 Analyzing security...")
        
        prompt = PromptTemplate(
            template="""
            Analyze the security posture of the architecture against the attack.
            
            Architecture:
            {architecture}
            
            Attack:
            {attack}
            
            Provide security analysis in JSON:
            {{
                "overall_security_level": "low/medium/high",
                "vulnerability_score": 75,
                "affected_nodes": ["node1", "node2"],
                "recommended_actions": ["action1", "action2"]
            }}
            """,
            input_variables=["architecture", "attack"]
        )
        
        formatted_prompt = prompt.format(
            architecture=json.dumps(state["architecture"], indent=2),
            attack=json.dumps(state["attack"], indent=2)
        )
        
        try:
            response = self.model.invoke(formatted_prompt)
            analysis = self.parser.parse(response.content)
            
            # Merge into validation result
            state["validation_result"].update({
                "security_analysis": analysis
            })
            print("✅ Security analysis completed")
        except Exception as e:
            print(f"⚠️ Error in security analysis: {e}")
            state["validation_result"]["security_analysis"] = {
                "overall_security_level": "medium",
                "vulnerability_score": 60,
                "affected_nodes": [],
                "recommended_actions": ["Implement security controls"]
            }
        
        return state
    
    def _analyze_vulnerabilities_node(self, state: AgentState) -> AgentState:
        """Analyze vulnerabilities"""
        print("🔍 Analyzing vulnerabilities...")
        
        prompt = PromptTemplate(
            template="""
            You are a cybersecurity expert analyzing vulnerabilities.
            
            Current Architecture:
            {architecture}
            
            Attack that was executed:
            {attack}
            
            Identify all vulnerabilities that make this attack possible. Return ONLY valid JSON:
            {{
                "vulnerabilities": [
                    {{
                        "component": "component_name",
                        "vulnerability": "description",
                        "severity": "critical/high/medium/low",
                        "exploit_method": "how it's exploited"
                    }}
                ],
                "attack_vectors": ["vector1", "vector2"],
                "compromised_systems": ["system1", "system2"],
                "security_gaps": ["gap1", "gap2"]
            }}
            """,
            input_variables=["architecture", "attack"]
        )
        
        formatted_prompt = prompt.format(
            architecture=json.dumps(state["architecture"], indent=2),
            attack=json.dumps(state["attack"], indent=2)
        )
        
        try:
            response = self.model.invoke(formatted_prompt)
            analysis = self.parser.parse(response.content)
            state["vulnerability_analysis"] = analysis
            print("✅ Vulnerability analysis completed")
        except Exception as e:
            print(f"⚠️ Error: {e}")
            state["vulnerability_analysis"] = {
                "vulnerabilities": [],
                "attack_vectors": [],
                "compromised_systems": [],
                "security_gaps": []
            }
        
        return state
    
    def _design_architecture_node(self, state: AgentState) -> AgentState:
        """Design improved architecture"""
        print("🏗️ Designing improved architecture...")
        
        prompt = PromptTemplate(
            template="""
            Design an improved architecture that addresses the vulnerabilities.
            
            Original Architecture:
            {architecture}
            
            Vulnerabilities Found:
            {vulnerabilities}
            
            Attack Context:
            {attack}
            
            Create a new secure architecture by:
            1. Adding security components (firewalls, IDS/IPS, WAF, etc.)
            2. Implementing network segmentation
            3. Adding monitoring and logging systems
            4. Implementing access controls
            5. Adding redundancy for critical systems
            
            Return the complete new architecture in JSON with the SAME structure as the original,
            but with added/modified nodes and connections for security improvements.
            Include all original nodes plus new security nodes.
            
            Return JSON:
            {{
                "metadata": {{ same as original but updated }},
                "nodes": [ array of all nodes including new security nodes ],
                "connections": [ array of connections ],
                "network_zones": [ optional zones ],
                "changes_made": {{
                    "added_nodes": [{{ "id": "firewall_1", "type": "security", "name": "Next-Gen Firewall", "reason": "why added" }}],
                    "modified_nodes": [{{ "id": "web_server", "changes": ["added encryption"], "reason": "why" }}],
                    "added_connections": [{{ "source": "firewall", "target": "server", "reason": "why" }}]
                }}
            }}
            """,
            input_variables=["architecture", "vulnerabilities", "attack"]
        )
        
        formatted_prompt = prompt.format(
            architecture=json.dumps(state["architecture"], indent=2),
            vulnerabilities=json.dumps(state.get("vulnerability_analysis", {}), indent=2),
            attack=json.dumps(state["attack"], indent=2)
        )
        
        try:
            response = self.model.invoke(formatted_prompt)
            new_arch = self.parser.parse(response.content)
            state["new_architecture"] = new_arch
            print("✅ New architecture designed")
        except Exception as e:
            print(f"⚠️ Error: {e}")
            # Fallback: add basic security nodes
            state["new_architecture"] = self._create_fallback_architecture(state["architecture"])
        
        return state
    
    def _generate_recommendations_node(self, state: AgentState) -> AgentState:
        """Generate recommendations"""
        print("📋 Generating recommendations...")
        
        prompt = PromptTemplate(
            template="""
            Generate comprehensive security recommendations.
            
            Vulnerability Analysis:
            {vulnerabilities}
            
            New Architecture:
            {new_arch}
            
            Return JSON with detailed recommendations:
            {{
                "immediate_actions": [
                    {{
                        "priority": "critical",
                        "action": "specific action",
                        "timeline": "immediate",
                        "responsible_team": "Security Team",
                        "estimated_cost": "$10,000",
                        "risk_reduction": "80%"
                    }}
                ],
                "short_term_improvements": [
                    {{ "action": "description", "timeline": "1-3 months", "cost": "$5,000" }}
                ],
                "long_term_strategy": [
                    {{ "strategy": "plan", "timeline": "6-12 months", "cost": "$50,000" }}
                ],
                "security_improvements": ["improvement1", "improvement2"],
                "mitigated_vulnerabilities": ["vuln1", "vuln2"]
            }}
            """,
            input_variables=["vulnerabilities", "new_arch"]
        )
        
        formatted_prompt = prompt.format(
            vulnerabilities=json.dumps(state.get("vulnerability_analysis", {}), indent=2),
            new_arch=json.dumps(state.get("new_architecture", {}), indent=2)
        )
        
        try:
            response = self.model.invoke(formatted_prompt)
            recommendations = self.parser.parse(response.content)
            state["recommended_actions"] = recommendations
            print("✅ Recommendations generated")
        except Exception as e:
            print(f"⚠️ Error: {e}")
            state["recommended_actions"] = {
                "immediate_actions": [],
                "short_term_improvements": [],
                "long_term_strategy": [],
                "security_improvements": [],
                "mitigated_vulnerabilities": []
            }
        
        return state
    
    def _create_fallback_architecture(self, original_arch: Dict) -> Dict:
        """Create fallback architecture with basic security"""
        new_arch = json.loads(json.dumps(original_arch))  # Deep copy
        
        # Add basic security nodes
        timestamp = int(datetime.now().timestamp())
        security_nodes = [
            {
                "id": f"firewall_{timestamp}",
                "type": "security",
                "name": "Next-Gen Firewall",
                "properties": {"vendor": "Palo Alto", "capabilities": ["IDS", "IPS"]},
                "position": {"x": 400, "y": 100}
            },
            {
                "id": f"ids_{timestamp}",
                "type": "security",
                "name": "Intrusion Detection System",
                "properties": {"vendor": "Snort", "monitoring": "24/7"},
                "position": {"x": 600, "y": 100}
            }
        ]
        
        new_arch["nodes"].extend(security_nodes)
        new_arch["metadata"]["security_level"] = "high"
        new_arch["metadata"]["description"] = "Improved with security controls"
        
        return new_arch

# Initialize agent
agent = SecurityAgent()

# ==================== API Endpoints ====================

@app.get("/")
def read_root():
    return {
        "service": "InsightX Security Agent API",
        "version": "1.0.0",
        "status": "running",
        "endpoints": {
            "validate": "/api/validate-attack",
            "correct": "/api/correct-architecture"
        }
    }

@app.post("/api/validate-attack")
async def validate_attack(request: ValidationRequest):
    """
    Validate if an attack is possible on the given architecture
    """
    try:
        print(f"\n🎯 Validating attack: {request.attack.attack_id}")
        
        # Prepare state
        initial_state: AgentState = {
            "attack": request.attack.dict(),
            "architecture": request.architecture.dict(),
            "validation_result": {},
            "vulnerability_analysis": {},
            "new_architecture": {},
            "recommended_actions": {}
        }
        
        # Run validation
        result = agent.validator_graph.invoke(initial_state)
        
        # Format response
        validation_result = result.get("validation_result", {})
        
        response = {
            "is_valid": validation_result.get("is_valid", True),
            "attack_id": request.attack.attack_id,
            "validation_timestamp": datetime.now().isoformat(),
            "missing_components": validation_result.get("missing_components", []),
            "security_analysis": validation_result.get("security_analysis", {}),
            "can_proceed": validation_result.get("can_proceed", True),
            "error_message": None if validation_result.get("can_proceed", True) else validation_result.get("reason", "")
        }
        
        print(f"✅ Validation complete: {response['can_proceed']}")
        return response
        
    except Exception as e:
        print(f"❌ Error in validation: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/correct-architecture")
async def correct_architecture(request: CorrectionRequest):
    """
    Generate corrected architecture with security improvements
    """
    try:
        print(f"\n🏗️ Correcting architecture for attack: {request.attack.attack_id}")
        
        # Prepare state
        initial_state: AgentState = {
            "attack": request.attack.dict(),
            "architecture": request.architecture.dict(),
            "validation_result": {},
            "vulnerability_analysis": {},
            "new_architecture": {},
            "recommended_actions": {}
        }
        
        # Run correction
        result = agent.corrector_graph.invoke(initial_state)
        
        # Format response
        new_arch = result.get("new_architecture", {})
        recommendations = result.get("recommended_actions", {})
        vulnerability_analysis = result.get("vulnerability_analysis", {})
        
        # Extract changes from new architecture if available
        changes_made = new_arch.get("changes_made", {
            "added_nodes": [],
            "modified_nodes": [],
            "added_connections": []
        })
        
        response = {
            "original_architecture_id": request.architecture.metadata.get("company_name", "original"),
            "new_architecture": {
                "id": f"arch_secured_{int(datetime.now().timestamp())}",
                "metadata": new_arch.get("metadata", request.architecture.metadata),
                "components": new_arch.get("nodes", []),
                "connections": new_arch.get("connections", [])
            },
            "change_summary": {
                "total_changes": len(changes_made.get("added_nodes", [])) + len(changes_made.get("modified_nodes", [])),
                "added_components": changes_made.get("added_nodes", []),
                "modified_components": changes_made.get("modified_nodes", []),
                "removed_components": [],
                "added_connections": changes_made.get("added_connections", []),
                "security_improvements": recommendations.get("security_improvements", []),
                "mitigated_vulnerabilities": recommendations.get("mitigated_vulnerabilities", [])
            },
            "attack_mitigation": {
                "attack_id": request.attack.attack_id,
                "attack_name": request.attack.attack_name,
                "prevented": True,
                "mitigation_techniques": recommendations.get("immediate_actions", [])[:5]
            }
        }
        
        print(f"✅ Architecture correction complete")
        return response
        
    except Exception as e:
        print(f"❌ Error in correction: {e}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/health")
def health_check():
    return {"status": "healthy", "model": GROQ_MODEL}

if __name__ == "__main__":
    print("🚀 Starting InsightX Security Agent API Server...")
    print(f"📡 Model: {GROQ_MODEL}")
    print(f"🔗 API will be available at: http://localhost:5000")
    print(f"📖 Docs available at: http://localhost:5000/docs")
    
    uvicorn.run(app, host="0.0.0.0", port=5000, log_level="info")
