# 🎯 VM ATTACK - QUICK TEST GUIDE
===============================

## ✅ Import Issue FIXED!

I've fixed the "Module not found: Can't resolve '../ui/card'" error by using inline Card components.

### 🧪 **Quick Test Steps**

#### 1. Start Backend API
```bash
cd backend/api
python security_agent_rulebased.py
```
**Expected:** Server starts on http://localhost:5000

#### 2. Start Frontend
```bash
cd client/src/my-next-app
npm run dev
```
**Expected:** Frontend starts on http://localhost:3000

#### 3. Test VM Attack Button
1. **Build an architecture** on canvas (add some components)
2. **Click "🎯 VM Attack Sim"** button in toolbar
3. **Modal should open** without import errors

#### 4. Test VM Attack API
```bash
# Test if backend VM attack endpoint works
curl -X POST http://localhost:5000/api/vm-attack-scenarios \
  -H "Content-Type: application/json" \
  -d '{"architecture": {"metadata": {}, "nodes": [{"id": "web1", "type": "web_server"}], "connections": []}}'
```

**Expected Response:**
```json
{
  "scenarios": [
    {
      "id": "sql_injection_1", 
      "name": "SQL Injection Attack",
      "severity": "HIGH"
    }
    // ... more scenarios
  ]
}
```

### 🔧 **What I Fixed**

**Before (Broken):**
```tsx
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
```

**After (Fixed):**
```tsx
// Simple Card Components (inline to avoid import issues)
const Card = ({ children, className = "", onClick }: any) => (
  <div className={`bg-gray-800 border border-gray-700 rounded-lg ${className}`} onClick={onClick}>
    {children}
  </div>
);
```

### 🚨 **If Still Getting Errors**

#### Error: "Cannot find module './ui/card'"
**Solution:** ✅ **FIXED** - Now using inline components

#### Error: "VM Attack Engine not available"
**Solution:** Make sure backend is running and enhanced_vm_attack_engine.py is in backend/sandbox/

#### Error: "Failed to load VM attack scenarios"
**Solution:** Check backend console for Python errors

### 📁 **File Locations**

- **VM Attack Modal:** `client/src/my-next-app/app/components/VMAttackModal.tsx`
- **Main Canvas:** `client/src/my-next-app/app/ArchitectureBuilder.tsx`
- **Backend API:** `backend/api/security_agent_rulebased.py`

### 🎯 **Expected User Flow**

1. ✅ Build architecture on canvas
2. ✅ Click "🎯 VM Attack Sim" button (orange button in toolbar)
3. ✅ Modal opens showing attack scenarios
4. ✅ Select scenario → Configure → Execute
5. ✅ See results and canvas updates

## 🎉 Ready to Test!

The import error is fixed. Your VM attack simulation should now work without module resolution issues! 🚀