"""
ATTACK SIMULATION ENGINE
========================

Analyzes attack scenarios against architecture components and provides
detailed information about what gets compromised, breached, and affected.
"""

import json
import sys
from datetime import datetime
from vm_components import VM_COMPONENTS, calculate_attack_impact, get_component_by_type

class AttackSimulationEngine:
    """
    Main engine for simulating attacks against virtual machine components
    """
    
    def __init__(self):
        self.simulation_results = []
        
    def analyze_attack_on_architecture(self, architecture_file, attack_file):
        """
        Analyze what happens when an attack is executed against an architecture
        
        Args:
            architecture_file: Path to architecture JSON file
            attack_file: Path to attack JSON file
            
        Returns:
            Detailed analysis of attack impact
        """
        
        # Load architecture and attack data
        try:
            with open(architecture_file, 'r', encoding='utf-8') as f:
                architecture = json.load(f)
        except Exception as e:
            return {"error": f"Failed to load architecture: {e}"}
            
        try:
            with open(attack_file, 'r', encoding='utf-8') as f:
                attack = json.load(f)
        except Exception as e:
            return {"error": f"Failed to load attack: {e}"}
        
        # Perform attack simulation
        simulation_result = {
            "simulation_id": f"sim_{datetime.now().strftime('%Y%m%d_%H%M%S')}",
            "architecture_name": architecture.get("name", architecture.get("metadata", {}).get("company_name", "Unknown")),
            "attack_name": attack.get("name", attack.get("metadata", {}).get("attack_name", "Unknown Attack")),
            "timestamp": datetime.now().isoformat(),
            "attack_phases": [],
            "total_impact": {
                "compromised_components": [],
                "breached_data": [],
                "exposed_credentials": [],
                "lateral_movement_paths": [],
                "business_impact_summary": ""
            },
            "security_gaps_identified": [],
            "post_attack_analysis": {}
        }
        
        # Identify target components from architecture
        target_components = self._identify_target_components(architecture, attack)
        
        # Simulate attack execution
        attack_path = attack.get("attack_path", attack.get("attack_stages", []))
        
        # Convert attack stages format to attack path format if needed
        if attack_path and "events" in attack_path[0]:
            # This is the detailed attack stages format
            converted_path = []
            for stage in attack_path:
                stage_events = stage.get("events", [])
                for event in stage_events:
                    if event.get("event_type") in ["sql_injection_attempt", "command_execution", "internal_port_scan", "database_connection_attempt", "database_query"]:
                        converted_path.append({
                            "name": stage.get("name", f"Stage {len(converted_path) + 1}"),
                            "type": self._convert_event_type_to_attack_type(event.get("event_type")),
                            "description": f"{event.get('event_type')} targeting {event.get('target')}",
                            "technique": event.get("details", {}).get("tool_signature", "Unknown technique"),
                            "estimated_time": f"{stage.get('timestamp_end', 0) - stage.get('timestamp_start', 0)} seconds"
                        })
            attack_path = converted_path
        
        for phase_idx, phase in enumerate(attack_path):
            phase_result = self._simulate_attack_phase(
                phase, 
                target_components, 
                architecture,
                phase_idx
            )
            
            simulation_result["attack_phases"].append(phase_result)
            
            # Update total impact
            self._update_total_impact(simulation_result["total_impact"], phase_result)
        
        # Generate post-attack analysis
        simulation_result["post_attack_analysis"] = self._generate_post_attack_analysis(
            simulation_result, architecture, attack
        )
        
        # Identify security gaps
        simulation_result["security_gaps_identified"] = self._identify_security_gaps(
            simulation_result, architecture
        )
        
        self.simulation_results.append(simulation_result)
        
        return simulation_result
    
    def _convert_event_type_to_attack_type(self, event_type):
        """Convert detailed event type to general attack type"""
        
        event_mapping = {
            "sql_injection_attempt": "sql_injection",
            "command_execution": "remote_code_execution", 
            "internal_port_scan": "lateral_movement",
            "database_connection_attempt": "credential_theft",
            "database_query": "data_exfiltration",
            "port_scan": "reconnaissance",
            "service_enumeration": "reconnaissance",
            "authentication_success": "credential_theft",
            "data_upload": "data_exfiltration"
        }
        
        return event_mapping.get(event_type, "unknown")
    
    def _identify_target_components(self, architecture, attack):
        """Identify which components in the architecture are targeted by the attack"""
        
        # Identify which components in the architecture are targeted by the attack
        target_components = []
        architecture_nodes = architecture.get("nodes", [])
        attack_targets = attack.get("target", [])
        
        # If no explicit targets, infer from attack stages/events
        if not attack_targets:
            stages = attack.get("attack_stages", attack.get("attack_path", []))
            for stage in stages:
                events = stage.get("events", [stage])
                for event in events:
                    target = event.get("target")
                    if target and target not in attack_targets:
                        attack_targets.append(target)
        
        for node in architecture_nodes:
            props = node.get("properties") or {}
            node_type = str(props.get("component_type") or node.get("type") or "").lower()
            node_label = str(node.get("label", node.get("name", ""))).lower()
            node_id = node.get("id", "")
            
            # Check if this node matches attack targets
            is_target = False
            for target in attack_targets:
                if (isinstance(target, str) and 
                    (target.lower() in node_type or target.lower() in node_label or target == node_id)):
                    is_target = True
                    break
            
            # Include all nodes for comprehensive analysis if no specific targets
            if not attack_targets or is_target:
                target_components.append({
                    "node_id": node.get("id"),
                    "node_label": node.get("label", node.get("name", "Unknown")),
                    "node_type": node_type,
                    "vm_component": get_component_by_type(node_type)
                })
        
        # Architecture-wide findings name no specific node: consider every node.
        if not target_components:
            for node in architecture_nodes:
                props = node.get("properties") or {}
                node_type = str(props.get("component_type") or node.get("type") or "").lower()
                target_components.append({
                    "node_id": node.get("id"),
                    "node_label": node.get("label", node.get("name", "Unknown")),
                    "node_type": node_type,
                    "vm_component": get_component_by_type(node_type)
                })

        return target_components
    
    def _simulate_attack_phase(self, phase, target_components, architecture, phase_idx):
        """Simulate a single phase of the attack"""
        
        phase_result = {
            "phase_number": phase_idx + 1,
            "phase_name": phase.get("name", f"Phase {phase_idx + 1}"),
            "attack_type": phase.get("type", "unknown"),
            "description": phase.get("description", ""),
            "targeted_components": [],
            "successful_compromises": [],
            "failed_attempts": [],
            "data_accessed": [],
            "credentials_obtained": [],
            "lateral_movement_achieved": [],
            "phase_duration": phase.get("estimated_time", "Unknown"),
            "success_probability": self._calculate_success_probability(phase, target_components)
        }
        
        attack_type = phase.get("type", "").lower()
        
        # Simulate attack against each target component
        for target in target_components:
            component_type = target["node_type"]
            
            if not target["vm_component"]:
                phase_result["failed_attempts"].append({
                    "target": target["node_label"],
                    "target_node_id": target["node_id"],
                    "reason": "Unknown component type",
                    "impact": "None"
                })
                continue
            
            # Calculate attack impact on this component
            impact = calculate_attack_impact(component_type, attack_type)
            
            if impact.get("error"):
                phase_result["failed_attempts"].append({
                    "target": target["node_label"],
                    "target_node_id": target["node_id"],
                    "reason": impact["error"],
                    "impact": "None"
                })
                continue
            
            # Determine if attack succeeds based on vulnerabilities
            attack_success = self._determine_attack_success(
                phase, target["vm_component"], impact
            )
            
            if attack_success:
                compromise_detail = {
                    "target_component": target["node_label"],
                    "target_node_id": target["node_id"],
                    "component_type": component_type,
                    "attack_vector": phase.get("technique", "Unknown"),
                    "vulnerabilities_exploited": self._get_exploited_vulnerabilities(
                        target["vm_component"], attack_type
                    ),
                    "impact_severity": impact.get("severity", "LOW"),
                    "compromised_assets": impact.get("compromised_assets", []),
                    "exposed_data_types": impact.get("exposed_data", []),
                    "credentials_harvested": impact.get("credential_exposure", []),
                    "lateral_movement_options": impact.get("lateral_movement_opportunities", []),
                    "business_impact": impact.get("business_impact", ""),
                    "time_to_compromise": self._estimate_compromise_time(phase, target["vm_component"]),
                    "detection_likelihood": self._estimate_detection_likelihood(phase, target["vm_component"])
                }
                
                phase_result["successful_compromises"].append(compromise_detail)
                phase_result["targeted_components"].append(target["node_label"])
                
                # Collect data accessed
                for asset in impact.get("compromised_assets", []):
                    data_breach = {
                        "asset_name": asset.get("name", "Unknown"),
                        "data_type": asset.get("type", "Unknown"),
                        "sensitivity_level": asset.get("sensitivity", "LOW"),
                        "size": asset.get("size", "Unknown"),
                        "location": asset.get("location", "Unknown"),
                        "contains": asset.get("contains", []),
                        "records_affected": asset.get("records", "Unknown")
                    }
                    phase_result["data_accessed"].append(data_breach)
                
                # Collect credentials obtained
                for cred in impact.get("credential_exposure", []):
                    credential_detail = {
                        "username": cred.get("username", "Unknown"),
                        "privilege_level": cred.get("privileges", "Unknown"), 
                        "password_strength": "WEAK" if "123" in cred.get("password", "") or len(cred.get("password", "")) < 8 else "MEDIUM",
                        "account_type": cred.get("privileges", "user"),
                        "home_directory": cred.get("home", "Unknown")
                    }
                    phase_result["credentials_obtained"].append(credential_detail)
                
                # Collect lateral movement opportunities
                for opportunity in impact.get("lateral_movement_opportunities", []):
                    phase_result["lateral_movement_achieved"].append({
                        "method": opportunity,
                        "potential_targets": self._identify_lateral_targets(
                            target, architecture, opportunity
                        )
                    })
            
            else:
                phase_result["failed_attempts"].append({
                    "target": target["node_label"],
                    "target_node_id": target["node_id"],
                    "reason": "Attack unsuccessful - insufficient vulnerabilities or defenses present",
                    "impact": "None"
                })
        
        return phase_result
    
    def _calculate_success_probability(self, phase, target_components):
        """Calculate probability of attack phase success"""
        
        if not target_components:
            return 0.0
        
        total_vulnerability_score = 0
        for target in target_components:
            if target["vm_component"]:
                vuln_score = len(target["vm_component"].get("vulnerabilities", []))
                total_vulnerability_score += vuln_score
        
        avg_vuln_score = total_vulnerability_score / len(target_components)
        
        # Simple probability calculation based on vulnerabilities present
        probability = min(0.95, avg_vuln_score * 0.2)  # Max 95% success rate
        
        return round(probability, 2)
    
    def _determine_attack_success(self, phase, component, impact):
        """Determine if attack succeeds against component"""
        
        attack_type = phase.get("type", "").lower()
        component_vulns = component.get("vulnerabilities", [])
        
        # Check if component has vulnerabilities that match attack
        matching_vulns = []
        for vuln in component_vulns:
            if self._attack_targets_vulnerability(attack_type, vuln["type"]):
                matching_vulns.append(vuln)
        
        if not matching_vulns:
            return False
        
        # Consider severity - higher severity vulns more likely to be exploited
        high_severity_vulns = [v for v in matching_vulns if v["severity"] in ["HIGH", "CRITICAL"]]
        
        if high_severity_vulns:
            return True
        elif len(matching_vulns) >= 2:  # Multiple medium/low vulns can combine
            return True
        else:
            return False
    
    def _attack_targets_vulnerability(self, attack_type, vuln_type):
        """Check if attack type can exploit vulnerability type"""
        
        attack_vuln_mapping = {
            "sql_injection": ["SQL_INJECTION", "WEAK_DATABASE_CREDENTIALS"],
            "xss": ["XSS"],
            "brute_force": ["WEAK_SSH", "WEAK_DATABASE_CREDENTIALS", "DEFAULT_CREDENTIALS", "WEAK_RDP_CONFIG"],
            "file_upload": ["FILE_UPLOAD"],
            "privilege_escalation": ["PRIVILEGE_ESCALATION", "WEAK_DOMAIN_POLICY", "ADMIN_SHARES"],
            "lateral_movement": ["ADMIN_SHARES", "KERBEROS_ATTACKS", "PRIVILEGED_ACCOUNTS", "WEAK_RDP_CONFIG"],
            "data_exfiltration": ["BACKUP_EXPOSURE", "UNENCRYPTED_CONNECTIONS", "FILE_UPLOAD"],
            "credential_theft": ["WEAK_DATABASE_CREDENTIALS", "DEFAULT_CREDENTIALS", "KERBEROS_ATTACKS"],
            "remote_code_execution": ["FILE_UPLOAD", "UNPATCHED_FIRMWARE", "BROWSER_VULNS"],
            "denial_of_service": ["UNPATCHED_FIRMWARE", "PERMISSIVE_RULES"]
        }
        
        return vuln_type in attack_vuln_mapping.get(attack_type, [])
    
    def _get_exploited_vulnerabilities(self, component, attack_type):
        """Get list of vulnerabilities that would be exploited by attack"""
        
        exploited_vulns = []
        for vuln in component.get("vulnerabilities", []):
            if self._attack_targets_vulnerability(attack_type, vuln["type"]):
                exploited_vulns.append({
                    "vulnerability": vuln["type"],
                    "severity": vuln["severity"],
                    "location": vuln["location"],
                    "description": vuln["description"],
                    "cve": vuln.get("cve", "N/A")
                })
        
        return exploited_vulns
    
    def _estimate_compromise_time(self, phase, component):
        """Estimate time to compromise component"""
        
        base_time = {
            "sql_injection": "15-30 minutes",
            "xss": "5-15 minutes", 
            "brute_force": "30-120 minutes",
            "file_upload": "10-20 minutes",
            "privilege_escalation": "20-60 minutes",
            "lateral_movement": "30-90 minutes",
            "data_exfiltration": "60-180 minutes"
        }
        
        attack_type = phase.get("type", "").lower()
        return base_time.get(attack_type, "Unknown")
    
    def _estimate_detection_likelihood(self, phase, component):
        """Estimate likelihood attack will be detected"""
        
        security_tools = component.get("security_tools", [])
        monitoring = component.get("monitoring", [])
        
        detection_score = len(security_tools) + len(monitoring)
        
        if detection_score >= 3:
            return "HIGH"
        elif detection_score >= 1:
            return "MEDIUM"
        else:
            return "LOW"
    
    def _identify_lateral_targets(self, compromised_component, architecture, movement_method):
        """Identify potential targets for lateral movement"""
        
        lateral_targets = []
        architecture_nodes = architecture.get("nodes", [])
        
        # Find connected components
        connections = architecture.get("connections", [])
        source_id = compromised_component["node_id"]
        
        for conn in connections:
            target_id = None
            if conn.get("source") == source_id:
                target_id = conn.get("target")
            elif conn.get("target") == source_id:
                target_id = conn.get("source")
            
            if target_id:
                # Find target node details
                for node in architecture_nodes:
                    if node.get("id") == target_id:
                        lateral_targets.append({
                            "target_component": node.get("label"),
                            "target_type": node.get("type"),
                            "movement_method": movement_method
                        })
        
        return lateral_targets
    
    def _update_total_impact(self, total_impact, phase_result):
        """Update total impact with phase results"""
        
        # Add compromised components
        for compromise in phase_result["successful_compromises"]:
            if compromise["target_component"] not in [c["component"] for c in total_impact["compromised_components"]]:
                total_impact["compromised_components"].append({
                    "component": compromise["target_component"],
                    "severity": compromise["impact_severity"],
                    "attack_vector": compromise["attack_vector"]
                })
        
        # Add breached data
        for data in phase_result["data_accessed"]:
            if data not in total_impact["breached_data"]:
                total_impact["breached_data"].append(data)
        
        # Add exposed credentials
        for cred in phase_result["credentials_obtained"]:
            if cred not in total_impact["exposed_credentials"]:
                total_impact["exposed_credentials"].append(cred)
        
        # Add lateral movement paths
        for movement in phase_result["lateral_movement_achieved"]:
            total_impact["lateral_movement_paths"].append(movement)
    
    def _generate_post_attack_analysis(self, simulation_result, architecture, attack):
        """Generate comprehensive post-attack analysis"""
        
        total_impact = simulation_result["total_impact"]
        
        analysis = {
            "attack_success_rate": len(total_impact["compromised_components"]) / max(1, len(architecture.get("nodes", []))),
            "data_breach_summary": {
                "total_assets_breached": len(total_impact["breached_data"]),
                "critical_data_exposed": len([d for d in total_impact["breached_data"] if d["sensitivity_level"] == "CRITICAL"]),
                "estimated_records_affected": sum([d.get("records_affected", 0) for d in total_impact["breached_data"] if isinstance(d.get("records_affected"), (int, float))]),
                "data_types_compromised": list(set([d["data_type"] for d in total_impact["breached_data"]]))
            },
            "credential_compromise_summary": {
                "total_accounts_compromised": len(total_impact["exposed_credentials"]),
                "privileged_accounts_compromised": len([c for c in total_impact["exposed_credentials"] if c["privilege_level"] in ["administrator", "sudo", "domain_admin", "DBA"]]),
                "weak_passwords_identified": len([c for c in total_impact["exposed_credentials"] if c["password_strength"] == "WEAK"])
            },
            "network_compromise_summary": {
                "lateral_movement_achieved": len(total_impact["lateral_movement_paths"]) > 0,
                "potential_further_targets": sum([len(path["potential_targets"]) for path in total_impact["lateral_movement_paths"]]),
                "compromise_spread_risk": "HIGH" if len(total_impact["lateral_movement_paths"]) > 2 else "MEDIUM" if len(total_impact["lateral_movement_paths"]) > 0 else "LOW"
            },
            "business_impact_assessment": {
                "operational_impact": self._assess_operational_impact(total_impact),
                "financial_impact": self._assess_financial_impact(total_impact),
                "regulatory_impact": self._assess_regulatory_impact(total_impact),
                "reputation_impact": self._assess_reputation_impact(total_impact)
            },
            "recovery_requirements": {
                "immediate_actions": self._get_immediate_actions(total_impact),
                "system_recovery": self._get_recovery_actions(total_impact),
                "security_improvements": self._get_security_improvements(simulation_result)
            }
        }
        
        return analysis
    
    def _identify_security_gaps(self, simulation_result, architecture):
        """Identify security gaps that enabled the attack"""
        
        gaps = []
        
        for phase in simulation_result["attack_phases"]:
            for compromise in phase["successful_compromises"]:
                
                # Analyze vulnerabilities that were exploited
                for vuln in compromise["vulnerabilities_exploited"]:
                    gap = {
                        "gap_type": "UNPATCHED_VULNERABILITY",
                        "description": f"Component {compromise['target_component']} has {vuln['vulnerability']} vulnerability",
                        "severity": vuln["severity"],
                        "recommendation": self._get_vulnerability_recommendation(vuln["vulnerability"]),
                        "affected_component": compromise["target_component"]
                    }
                    
                    if gap not in gaps:
                        gaps.append(gap)
                
                # Analyze detection gaps
                if compromise["detection_likelihood"] == "LOW":
                    gaps.append({
                        "gap_type": "INSUFFICIENT_MONITORING",
                        "description": f"Component {compromise['target_component']} lacks adequate security monitoring",
                        "severity": "HIGH",
                        "recommendation": "Implement comprehensive logging and monitoring solutions",
                        "affected_component": compromise["target_component"]
                    })
                
                # Analyze weak credentials
                for cred in compromise["credentials_harvested"]:
                    if "123" in str(cred) or "admin" in str(cred).lower():
                        gaps.append({
                            "gap_type": "WEAK_CREDENTIALS",
                            "description": f"Weak or default credentials found on {compromise['target_component']}",
                            "severity": "HIGH",
                            "recommendation": "Implement strong password policies and eliminate default credentials",
                            "affected_component": compromise["target_component"]
                        })
        
        return gaps
    
    def _get_vulnerability_recommendation(self, vuln_type):
        """Get recommendation for fixing vulnerability"""
        
        recommendations = {
            "SQL_INJECTION": "Implement parameterized queries and input validation",
            "XSS": "Implement output encoding and Content Security Policy",
            "WEAK_DATABASE_CREDENTIALS": "Use strong passwords and database security best practices",
            "DEFAULT_CREDENTIALS": "Change all default credentials immediately",
            "FILE_UPLOAD": "Implement file type restrictions and secure upload handling",
            "WEAK_SSH": "Disable root login, use key authentication, implement fail2ban",
            "WEAK_RDP_CONFIG": "Enable Network Level Authentication, use strong passwords",
            "PRIVILEGE_ESCALATION": "Implement least privilege principles and regular access reviews",
            "KERBEROS_ATTACKS": "Implement strong Kerberos policies and monitoring",
            "UNPATCHED_FIRMWARE": "Establish regular patching schedule and vulnerability management",
            "PERMISSIVE_RULES": "Implement principle of least privilege for firewall rules"
        }
        
        return recommendations.get(vuln_type, "Review and remediate identified vulnerability")
    
    def _assess_operational_impact(self, total_impact):
        """Assess operational impact of attack"""
        
        critical_components = [c for c in total_impact["compromised_components"] if c["severity"] == "CRITICAL"]
        
        if len(critical_components) > 0:
            return "SEVERE - Critical systems compromised, significant service disruption expected"
        elif len(total_impact["compromised_components"]) > 2:
            return "HIGH - Multiple systems compromised, moderate service impact"
        elif len(total_impact["compromised_components"]) > 0:
            return "MEDIUM - Limited system compromise, minimal service impact"
        else:
            return "LOW - No significant operational impact"
    
    def _assess_financial_impact(self, total_impact):
        """Assess financial impact of attack"""
        
        critical_data = [d for d in total_impact["breached_data"] if d["sensitivity_level"] == "CRITICAL"]
        
        if len(critical_data) > 0:
            return "HIGH - Potential regulatory fines, customer compensation, revenue loss"
        elif len(total_impact["breached_data"]) > 0:
            return "MEDIUM - Incident response costs, potential legal expenses"
        else:
            return "LOW - Minimal financial impact expected"
    
    def _assess_regulatory_impact(self, total_impact):
        """Assess regulatory compliance impact"""
        
        data_types = [d["data_type"] for d in total_impact["breached_data"]]
        
        if "customer_data" in data_types or "financial_data" in data_types:
            return "HIGH - Data breach notification required, potential regulatory investigation"
        elif "authentication_data" in data_types:
            return "MEDIUM - Security incident reporting may be required"
        else:
            return "LOW - Minimal regulatory impact"
    
    def _assess_reputation_impact(self, total_impact):
        """Assess reputational impact"""
        
        if len(total_impact["breached_data"]) > 2:
            return "HIGH - Significant customer trust impact, public disclosure likely"
        elif len(total_impact["breached_data"]) > 0:
            return "MEDIUM - Customer notification required, moderate reputation impact"
        else:
            return "LOW - Minimal reputation impact"
    
    def _get_immediate_actions(self, total_impact):
        """Get immediate response actions required"""
        
        actions = [
            "Isolate compromised systems from network",
            "Change all potentially compromised credentials",
            "Preserve forensic evidence",
            "Activate incident response team"
        ]
        
        if total_impact["breached_data"]:
            actions.append("Begin customer notification process")
            actions.append("Engage legal counsel for breach response")
        
        if total_impact["lateral_movement_paths"]:
            actions.append("Conduct full network security scan")
            actions.append("Review all system access logs")
        
        return actions
    
    def _get_recovery_actions(self, total_impact):
        """Get system recovery actions"""
        
        actions = [
            "Rebuild compromised systems from clean backups",
            "Apply all security patches and updates", 
            "Implement additional monitoring on recovered systems",
            "Conduct security assessment before bringing systems online"
        ]
        
        return actions
    
    def _get_security_improvements(self, simulation_result):
        """Get security improvement recommendations"""
        
        improvements = []
        
        # Analyze attack phases to identify improvement areas
        for phase in simulation_result["attack_phases"]:
            if phase["successful_compromises"]:
                improvements.extend([
                    "Implement multi-factor authentication",
                    "Deploy endpoint detection and response (EDR)",
                    "Establish security awareness training program",
                    "Implement network segmentation",
                    "Deploy security information and event management (SIEM)"
                ])
        
        return list(set(improvements))  # Remove duplicates
    
    def generate_detailed_report(self, simulation_result):
        """Generate a detailed human-readable report"""
        
        report = []
        report.append("="*80)
        report.append("CYBERSECURITY ATTACK SIMULATION REPORT")
        report.append("="*80)
        report.append("")
        
        # Executive Summary
        report.append("EXECUTIVE SUMMARY")
        report.append("-"*50)
        report.append(f"Simulation ID: {simulation_result['simulation_id']}")
        report.append(f"Architecture: {simulation_result['architecture_name']}")
        report.append(f"Attack Scenario: {simulation_result['attack_name']}")
        report.append(f"Analysis Date: {simulation_result['timestamp']}")
        report.append("")
        
        total_impact = simulation_result['total_impact']
        report.append(f"Components Compromised: {len(total_impact['compromised_components'])}")
        report.append(f"Data Assets Breached: {len(total_impact['breached_data'])}")
        report.append(f"Credentials Exposed: {len(total_impact['exposed_credentials'])}")
        report.append(f"Lateral Movement Achieved: {'Yes' if total_impact['lateral_movement_paths'] else 'No'}")
        report.append("")
        
        # Attack Timeline
        report.append("ATTACK EXECUTION TIMELINE")
        report.append("-"*50)
        
        for phase in simulation_result['attack_phases']:
            report.append(f"\nPhase {phase['phase_number']}: {phase['phase_name']}")
            report.append(f"  Attack Type: {phase['attack_type']}")
            report.append(f"  Duration: {phase['phase_duration']}")
            report.append(f"  Success Probability: {phase['success_probability']*100:.1f}%")
            
            if phase['successful_compromises']:
                report.append("  ✅ SUCCESSFUL COMPROMISES:")
                for compromise in phase['successful_compromises']:
                    report.append(f"    • {compromise['target_component']} ({compromise['component_type']})")
                    report.append(f"      - Attack Vector: {compromise['attack_vector']}")
                    report.append(f"      - Impact Severity: {compromise['impact_severity']}")
                    report.append(f"      - Time to Compromise: {compromise['time_to_compromise']}")
                    report.append(f"      - Detection Likelihood: {compromise['detection_likelihood']}")
            
            if phase['failed_attempts']:
                report.append("  ❌ FAILED ATTEMPTS:")
                for failure in phase['failed_attempts']:
                    report.append(f"    • {failure['target']}: {failure['reason']}")
        
        # Data Breach Analysis
        if total_impact['breached_data']:
            report.append("\n" + "="*80)
            report.append("DATA BREACH ANALYSIS")
            report.append("="*80)
            
            for data in total_impact['breached_data']:
                report.append(f"\n🗃️ {data['asset_name']}")
                report.append(f"  Type: {data['data_type']}")
                report.append(f"  Sensitivity: {data['sensitivity_level']}")
                report.append(f"  Size: {data['size']}")
                report.append(f"  Location: {data['location']}")
                if data.get('records_affected') and isinstance(data.get('records_affected'), (int, float)):
                    report.append(f"  Records Affected: {data['records_affected']:,}")
                if data['contains']:
                    report.append(f"  Contains: {', '.join(data['contains'])}")
        
        # Credential Compromise
        if total_impact['exposed_credentials']:
            report.append("\n" + "="*80)
            report.append("CREDENTIAL COMPROMISE ANALYSIS")
            report.append("="*80)
            
            for cred in total_impact['exposed_credentials']:
                report.append(f"\n👤 {cred['username']}")
                report.append(f"  Privilege Level: {cred['privilege_level']}")
                report.append(f"  Password Strength: {cred['password_strength']}")
                report.append(f"  Account Type: {cred['account_type']}")
                report.append(f"  Home Directory: {cred['home_directory']}")
        
        # Business Impact Assessment
        analysis = simulation_result['post_attack_analysis']
        report.append("\n" + "="*80)
        report.append("BUSINESS IMPACT ASSESSMENT")
        report.append("="*80)
        
        impact_assessment = analysis['business_impact_assessment']
        report.append(f"\n📊 Operational Impact: {impact_assessment['operational_impact']}")
        report.append(f"💰 Financial Impact: {impact_assessment['financial_impact']}")
        report.append(f"📋 Regulatory Impact: {impact_assessment['regulatory_impact']}")
        report.append(f"🏢 Reputation Impact: {impact_assessment['reputation_impact']}")
        
        # Security Gaps
        if simulation_result['security_gaps_identified']:
            report.append("\n" + "="*80)
            report.append("SECURITY GAPS IDENTIFIED")
            report.append("="*80)
            
            for gap in simulation_result['security_gaps_identified']:
                report.append(f"\n⚠️ {gap['gap_type']}")
                report.append(f"  Component: {gap['affected_component']}")
                report.append(f"  Severity: {gap['severity']}")
                report.append(f"  Description: {gap['description']}")
                report.append(f"  Recommendation: {gap['recommendation']}")
        
        # Recovery Requirements
        report.append("\n" + "="*80)
        report.append("RECOVERY REQUIREMENTS")
        report.append("="*80)
        
        recovery = analysis['recovery_requirements']
        report.append("\n🚨 IMMEDIATE ACTIONS REQUIRED:")
        for action in recovery['immediate_actions']:
            report.append(f"  • {action}")
        
        report.append("\n🔧 SYSTEM RECOVERY:")
        for action in recovery['system_recovery']:
            report.append(f"  • {action}")
        
        report.append("\n🛡️ SECURITY IMPROVEMENTS:")
        for improvement in recovery['security_improvements']:
            report.append(f"  • {improvement}")
        
        report.append("\n" + "="*80)
        report.append("END OF REPORT")
        report.append("="*80)
        
        return "\n".join(report)


def main():
    """Main function to run attack simulation"""
    
    if len(sys.argv) != 3:
        print("Usage: python attack_simulation.py <architecture.json> <attack.json>")
        sys.exit(1)
    
    architecture_file = sys.argv[1]
    attack_file = sys.argv[2]
    
    # Initialize simulation engine
    engine = AttackSimulationEngine()
    
    # Run simulation
    print("🎯 Starting Attack Simulation...")
    result = engine.analyze_attack_on_architecture(architecture_file, attack_file)
    
    if "error" in result:
        print(f"❌ Simulation failed: {result['error']}")
        sys.exit(1)
    
    # Generate and display report
    report = engine.generate_detailed_report(result)
    print(report)
    
    # Save report to file
    output_file = f"attack_simulation_report_{result['simulation_id']}.txt"
    with open(output_file, 'w') as f:
        f.write(report)
    
    print(f"\n📝 Report saved to: {output_file}")

if __name__ == "__main__":
    main()