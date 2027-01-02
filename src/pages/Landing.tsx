import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { MIN_PASSWORD_LENGTH } from '../lib/password';
import { useAuth } from '../context/AuthContext';
import { 
  Beaker, 
  ShieldCheck, 
  ArrowRight, 
  CheckCircle2, 
  Folder, 
  Bug, 
  FileSpreadsheet, 
  Layers, 
  Users, 
  Eye, 
  EyeOff, 
  LogIn, 
  UserPlus, 
  KeyRound, 
  Check, 
  Activity,
  X,
  AlertCircle,
  LogOut,
  Sun,
  Moon,
  Briefcase,
  Building2,
  Settings
} from 'lucide-react';

export default function Landing() {
  const { user, twoStepCodeNeeded, profile, signIn, signUp, signOut, resetPassword, loading, error: authContextError } = useAuth();
  const navigate = useNavigate();

  // User's name as registered in the system (profile or auth metadata)
  const userDisplayName = 
    profile?.displayName || 
    (user?.user_metadata as any)?.full_name || 
    (user?.user_metadata as any)?.displayName || 
    (user as any)?.displayName || 
    (user?.email ? user.email.split('@')[0] : 'User');

  const userInitials = (userDisplayName || 'U')
    .split(' ')
    .filter(Boolean)
    .map((n: string) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase() || 'U';

  // Theme state: defaults to 'light' for the lighter, crisp background requested
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('qa_nexus_landing_theme') as 'light' | 'dark') || 'light';
  });

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    localStorage.setItem('qa_nexus_landing_theme', next);
  };

  const isLight = theme === 'light';

  // Creator photo lightbox modal state
  const [isPhotoOpen, setIsPhotoOpen] = useState(false);

  useEffect(() => {
    if (!isPhotoOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsPhotoOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPhotoOpen]);

  // Auth Modal State (Only used when guest user clicks Sign In / Create Account)
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'forgot'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [organizationName, setOrganizationName] = useState('');
  const [signUpSuccess, setSignUpSuccess] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  // Interactive Preview Tab
  const [previewTab, setPreviewTab] = useState<'execution' | 'defects' | 'compliance'>('execution');

  const openAuth = (mode: 'login' | 'signup') => {
    if (user || twoStepCodeNeeded) {
      navigate('/dashboard');
      return;
    }
    setAuthMode(mode);
    setAuthError('');
    setSignUpSuccess(false);
    setResetSent(false);
    setIsAuthOpen(true);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSignUpSuccess(false);
    setAuthLoading(true);

    try {
      if (authMode === 'forgot') {
        await resetPassword(email);
        setResetSent(true);
      } else if (authMode === 'signup') {
        const data = await signUp(email, password, organizationName);
        if (data?.user && !data.session) {
          setSignUpSuccess(true);
        } else {
          setIsAuthOpen(false);
          navigate('/dashboard');
        }
      } else {
        await signIn(email, password);
        setIsAuthOpen(false);
        navigate('/dashboard');
      }
    } catch (err: any) {
      setAuthError(err.message || 'Authentication operation failed');
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <div className={`min-h-screen transition-colors duration-200 ${
      isLight 
        ? 'bg-slate-50 text-slate-800 selection:bg-blue-600 selection:text-white' 
        : 'bg-slate-900 text-slate-100 selection:bg-blue-600 selection:text-white'
    }`}>
      {/* Navigation Header */}
      <header className={`sticky top-0 z-40 backdrop-blur-md border-b transition-colors ${
        isLight 
          ? 'bg-white/85 border-slate-200/80 shadow-xs' 
          : 'bg-slate-900/85 border-slate-800'
      }`}>
        <div className="w-full max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14 h-20 flex items-center justify-between">
          {/* Logo */}
          <div 
            className="flex items-center gap-2 sm:gap-3 cursor-pointer select-none" 
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <div className="w-10 h-10 flex-shrink-0 bg-blue-600 rounded-xl flex items-center justify-center shadow-md shadow-blue-600/25 text-white">
              <Beaker size={22} />
            </div>
            <div>
              <span className={`font-extrabold text-xl tracking-tight block whitespace-nowrap ${isLight ? 'text-slate-900' : 'text-white'}`}>
                QA Buddy
              </span>
              <span className={`hidden sm:block text-[11px] font-medium -mt-1 whitespace-nowrap ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                Your Test Management Application
              </span>
            </div>
          </div>

          {/* Center Navigation Links */}
          <nav className={`hidden ${user ? 'min-[1400px]:flex' : 'xl:flex'} items-center gap-6 2xl:gap-8 whitespace-nowrap text-sm font-medium ${
            isLight ? 'text-slate-600' : 'text-slate-300'
          }`}>
            <a href="#overview" className={`transition-colors ${isLight ? 'hover:text-blue-600' : 'hover:text-white'}`}>Overview</a>
            <a href="#organization" className={`transition-colors ${isLight ? 'hover:text-blue-600' : 'hover:text-white'}`}>Organizations</a>
            <a href="#capabilities" className={`transition-colors ${isLight ? 'hover:text-blue-600' : 'hover:text-white'}`}>Capabilities</a>
            <a href="#workflow-steps" className={`transition-colors ${isLight ? 'hover:text-blue-600' : 'hover:text-white'}`}>How It Works</a>
            <a href="#security" className={`transition-colors ${isLight ? 'hover:text-blue-600' : 'hover:text-white'}`}>Security</a>
          </nav>

          {/* Action CTAs & Theme Switcher */}
          <div className="flex items-center gap-1 sm:gap-3">
            {/* Theme Toggle Button */}
            <button
              onClick={toggleTheme}
              className={`p-2 rounded-xl border transition-colors cursor-pointer flex items-center justify-center ${
                isLight 
                  ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700' 
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-amber-300'
              }`}
              title={isLight ? 'Switch to Dark background' : 'Switch to Lighter background'}
              aria-label="Toggle background theme"
            >
              {isLight ? <Moon size={18} /> : <Sun size={18} />}
            </button>

            {loading ? (
              <div className={`w-28 h-9 rounded-xl animate-pulse ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`} />
            ) : user ? (
              /* Strictly authenticated user view: NO Sign In or Sign Up buttons */
              <div className="flex items-center gap-1.5 sm:gap-2.5">
                {/* User's name as in the system (positioned right next to background color changer) */}
                <button
                  onClick={() => navigate('/profile')}
                  className={`flex items-center gap-2 px-1.5 lg:px-3 py-1.5 rounded-xl border text-sm font-medium transition-colors cursor-pointer select-none ${
                    isLight 
                      ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800' 
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                  }`}
                  title={`Signed in as ${userDisplayName} (${user.email || ''}) — Click to view profile`}
                >
                  <div className="w-6 h-6 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center flex-shrink-0 shadow-xs">
                    {userInitials}
                  </div>
                  <span className="hidden lg:inline font-medium max-w-[120px] truncate">
                    {userDisplayName}
                  </span>
                </button>

                <button
                  onClick={() => navigate('/dashboard')}
                  className="px-3 sm:px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-all shadow-md shadow-blue-600/20 flex items-center gap-2 cursor-pointer"
                >
                  Dashboard <ArrowRight size={16} className="hidden sm:block" />
                </button>
                <button
                  onClick={() => signOut()}
                  className={`hidden sm:flex px-3 py-2 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors cursor-pointer items-center gap-1.5 ${
                    isLight ? 'text-slate-500 hover:text-red-600 hover:bg-red-50' : 'text-slate-400 hover:text-red-400'
                  }`}
                  title="Sign Out"
                >
                  <LogOut size={14} />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              /* Public guest view: Sign In and Create Account options */
              <>
                <button
                  onClick={() => openAuth('login')}
                  className={`px-2 sm:px-3.5 py-2 text-sm font-semibold rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                    isLight 
                      ? 'text-slate-700 hover:text-blue-600 hover:bg-slate-100' 
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  onClick={() => openAuth('signup')}
                  className="px-3 sm:px-4 py-2.5 whitespace-nowrap bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-all shadow-md shadow-blue-600/25 flex items-center gap-2 cursor-pointer"
                >
                  <span className="sm:hidden">Sign Up</span>
                  <span className="hidden sm:inline">Create Account</span>
                  <ArrowRight size={16} className="hidden sm:block" />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section with Lighter Background */}
      <section id="overview" className={`relative py-14 md:py-20 overflow-hidden border-b transition-colors ${
        isLight 
          ? 'bg-gradient-to-b from-white via-slate-50 to-slate-100/70 border-slate-200' 
          : 'bg-slate-900 border-slate-800'
      }`}>
        {/* Soft background ambient lighting */}
        <div className={`absolute top-10 left-1/2 -translate-x-1/2 w-[720px] h-[340px] rounded-full blur-[130px] pointer-events-none ${
          isLight ? 'bg-blue-400/15' : 'bg-blue-600/15'
        }`} />
        <div className={`absolute top-24 right-12 w-80 h-80 rounded-full blur-[110px] pointer-events-none ${
          isLight ? 'bg-indigo-300/15' : 'bg-indigo-600/10'
        }`} />

        <div className="w-full max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14 relative z-10 grid lg:grid-cols-2 gap-12 xl:gap-16 items-center">
          <div className="text-center lg:text-left">
          <div className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold mb-6 shadow-xs border ${
            isLight 
              ? 'bg-blue-50 border-blue-200 text-blue-700' 
              : 'bg-slate-800 border-slate-700 text-blue-400'
          }`}>
            <ShieldCheck size={14} className={isLight ? 'text-emerald-600' : 'text-emerald-400'} />
            <span>Test management with a built-in audit log</span>
          </div>

          <h1 className={`text-4xl sm:text-5xl xl:text-6xl font-extrabold tracking-tight leading-tight xl:leading-[1.15] ${
            isLight ? 'text-slate-900' : 'text-white'
          }`}>
            Unified Quality Engineering & Release Governance
          </h1>

          <p className={`mt-6 text-lg sm:text-xl leading-relaxed ${
            isLight ? 'text-slate-600' : 'text-slate-300'
          }`}>
            Centralize test case authoring, milestone releases, live execution tracking, defects and a protected audit log in one workspace.
          </p>

          <div className="mt-10 flex flex-col sm:flex-row sm:flex-wrap items-center justify-center lg:justify-start gap-4">
            {loading ? (
              <div className={`w-56 h-12 rounded-xl animate-pulse ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`} />
            ) : user ? (
              /* Authenticated User CTAs: No login/sign up prompts */
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full sm:w-auto">
                <button
                  onClick={() => navigate('/dashboard')}
                  className="w-full sm:w-auto px-7 py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-base transition-all shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 cursor-pointer"
                >
                  Go to Workspace Dashboard <ArrowRight size={18} />
                </button>
                <button
                  onClick={() => navigate('/projects')}
                  className={`w-full sm:w-auto px-7 py-3.5 font-semibold rounded-xl text-base transition-colors flex items-center justify-center gap-2 cursor-pointer border ${
                    isLight 
                      ? 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300 shadow-xs' 
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  }`}
                >
                  <Folder size={18} />
                  View Projects
                </button>
              </div>
            ) : (
              /* Guest User CTAs */
              <>
                <button
                  onClick={() => openAuth('signup')}
                  className="w-full sm:w-auto px-7 py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-base transition-all shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserPlus size={18} />
                  Start Free Workspace
                </button>
                <button
                  onClick={() => openAuth('login')}
                  className={`w-full sm:w-auto px-7 py-3.5 font-semibold rounded-xl text-base transition-colors flex items-center justify-center gap-2 cursor-pointer border ${
                    isLight 
                      ? 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300 shadow-xs' 
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  }`}
                >
                  <LogIn size={18} />
                  Sign In to Workspace
                </button>
              </>
            )}
            <a
              href="#workflow-steps"
              className={`text-sm font-semibold transition-colors py-2 px-3 ${
                isLight ? 'text-slate-600 hover:text-blue-600' : 'text-slate-400 hover:text-white'
              }`}
            >
              See How It Works ↓
            </a>
          </div>

          </div>

          {/* Interactive Workspace Preview Mockup with Crisp Light Card Styling */}
          <div className={`min-w-0 border rounded-2xl p-4 sm:p-6 text-left relative overflow-hidden transition-all ${
            isLight 
              ? 'bg-white border-slate-200/90 shadow-xl shadow-slate-200/50' 
              : 'bg-slate-800/90 border-slate-700/80 shadow-2xl'
          }`}>
            {/* Header of mockup */}
            <div className={`flex flex-wrap items-center justify-between pb-4 border-b gap-3 ${
              isLight ? 'border-slate-200' : 'border-slate-700'
            }`}>
              <div className="flex items-center gap-3">
                <div className="flex gap-1.5">
                  <div className="w-3 h-3 rounded-full bg-red-400" />
                  <div className="w-3 h-3 rounded-full bg-amber-400" />
                  <div className="w-3 h-3 rounded-full bg-emerald-400" />
                </div>
                <span className={`text-xs font-mono font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  QA Buddy / Workspace: Acme Corp / Release v2.4.0
                </span>
              </div>

              {/* Segmented Interactive Tabs */}
              <div className={`flex items-center gap-1 p-1 rounded-lg border text-xs ${
                isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-900 border-slate-700'
              }`}>
                <button
                  onClick={() => setPreviewTab('execution')}
                  className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                    previewTab === 'execution' 
                      ? 'bg-blue-600 text-white shadow-xs' 
                      : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Test Runs
                </button>
                <button
                  onClick={() => setPreviewTab('defects')}
                  className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                    previewTab === 'defects' 
                      ? 'bg-blue-600 text-white shadow-xs' 
                      : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Defect Triage
                </button>
                <button
                  onClick={() => setPreviewTab('compliance')}
                  className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                    previewTab === 'compliance' 
                      ? 'bg-blue-600 text-white shadow-xs' 
                      : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Audit Log
                </button>
              </div>
            </div>

            {/* Mockup KPI Stats Row */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-5">
              <div className={`border p-3.5 rounded-xl ${
                isLight ? 'bg-slate-50/80 border-slate-200' : 'bg-slate-900/70 border-slate-700/80'
              }`}>
                <div className={`text-[11px] font-semibold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Total Test Cases</div>
                <div className={`text-2xl font-bold mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>148</div>
              </div>
              <div className={`border p-3.5 rounded-xl ${
                isLight ? 'bg-slate-50/80 border-slate-200' : 'bg-slate-900/70 border-slate-700/80'
              }`}>
                <div className={`text-[11px] font-semibold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Pass Rate</div>
                <div className="text-2xl font-bold text-emerald-600 mt-0.5">94.8%</div>
              </div>
              <div className={`border p-3.5 rounded-xl ${
                isLight ? 'bg-slate-50/80 border-slate-200' : 'bg-slate-900/70 border-slate-700/80'
              }`}>
                <div className={`text-[11px] font-semibold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Active Defects</div>
                <div className="text-2xl font-bold text-amber-600 mt-0.5">3 Open</div>
              </div>
              <div className={`border p-3.5 rounded-xl ${
                isLight ? 'bg-slate-50/80 border-slate-200' : 'bg-slate-900/70 border-slate-700/80'
              }`}>
                <div className={`text-[11px] font-semibold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Audit Log</div>
                <div className="text-2xl font-bold text-blue-600 mt-0.5">Intact</div>
              </div>
            </div>

            {/* Dynamic preview content */}
            {previewTab === 'execution' && (
              <div className="space-y-2 text-xs font-mono">
                <div className={`p-3 rounded-xl border flex items-center justify-between ${
                  isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-slate-900/80 border-slate-700'
                }`}>
                  <div className="flex items-center gap-3">
                    <span className="text-blue-600 font-bold">TC-001</span>
                    <span className={`font-sans font-medium ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                      Sign in with a valid email and password
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-sans font-semibold">
                    Passed
                  </span>
                </div>
                <div className={`p-3 rounded-xl border flex items-center justify-between ${
                  isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-slate-900/80 border-slate-700'
                }`}>
                  <div className="flex items-center gap-3">
                    <span className="text-blue-600 font-bold">TC-002</span>
                    <span className={`font-sans font-medium ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                      Bulk Test Case Import via XLSX Spreadsheet
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-sans font-semibold">
                    Passed
                  </span>
                </div>
                <div className={`p-3 rounded-xl border flex items-center justify-between ${
                  isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-slate-900/80 border-slate-700'
                }`}>
                  <div className="flex items-center gap-3">
                    <span className="text-blue-600 font-bold">TC-003</span>
                    <span className={`font-sans font-medium ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                      Screen locks after 15 minutes without activity
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-sans font-semibold">
                    In Progress
                  </span>
                </div>
              </div>
            )}

            {previewTab === 'defects' && (
              <div className="space-y-2 text-xs font-mono">
                <div className={`p-3 rounded-xl border flex items-center justify-between ${
                  isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-slate-900/80 border-slate-700'
                }`}>
                  <div className="flex items-center gap-3">
                    <span className="text-red-600 font-bold">DEF-014</span>
                    <span className={`font-sans font-medium ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                      Screenshot upload fails on mobile viewport boundary
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-sans">
                    <span className="text-red-700 font-semibold uppercase text-[10px] bg-red-50 border border-red-200 px-2 py-0.5 rounded">Critical</span>
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px]">In Progress</span>
                  </div>
                </div>
                <div className={`p-3 rounded-xl border flex items-center justify-between ${
                  isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-slate-900/80 border-slate-700'
                }`}>
                  <div className="flex items-center gap-3">
                    <span className="text-amber-600 font-bold">DEF-015</span>
                    <span className={`font-sans font-medium ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                      CSV export character escaping on special symbols
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-sans">
                    <span className="text-amber-700 font-semibold uppercase text-[10px] bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">Medium</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px]">Resolved</span>
                  </div>
                </div>
              </div>
            )}

            {previewTab === 'compliance' && (
              <div className="space-y-2 text-xs font-mono">
                <div className={`p-3 rounded-xl border flex items-center justify-between ${
                  isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-slate-900/80 border-slate-700'
                }`}>
                  <div className="flex items-center gap-3">
                    <span className="text-emerald-600 font-bold">TESTCASE_UPDATED</span>
                    <span className={`font-sans font-medium ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                      TC-002 changed from In Progress to Passed
                    </span>
                  </div>
                  <span className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Just now</span>
                </div>
                <div className={`p-3 rounded-xl border flex items-center justify-between ${
                  isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-slate-900/80 border-slate-700'
                }`}>
                  <div className="flex items-center gap-3">
                    <span className="text-emerald-600 font-bold">MEMBER_ADDED</span>
                    <span className={`font-sans font-medium ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                      New Viewer added to Acme Corp
                    </span>
                  </div>
                  <span className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Today</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Organization Section */}
      <section id="organization" className={`py-14 md:py-20 border-t ${isLight ? 'bg-white border-slate-200' : 'bg-slate-800/40 border-slate-800'}`}>
        <div className="w-full max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14">
          <div className="text-center max-w-5xl mx-auto mb-10">
            <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold mb-4 border ${
              isLight ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-slate-800 border-slate-700 text-blue-400'
            }`}>
              <Building2 size={14} />
              <span>For Organizations</span>
            </div>
            <h2 className={`text-3xl sm:text-4xl font-extrabold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
              Your Organization is governed by your Admin
            </h2>
            <p className={`mt-4 text-base ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
              Start with your organization's own account, then create its workspaces. Your admin controls the people and settings, with no need to wait for anyone outside your organization to approve changes.
            </p>
          </div>

          <ol className="flex flex-col lg:flex-row items-stretch gap-3 mb-10">
            {[
              { icon: Building2, name: 'Organization', text: 'Your own account, governed by your admin' },
              { icon: Briefcase, name: 'Workspaces', text: 'One for each team, client or department' },
              { icon: Folder, name: 'Projects', text: 'The products you test' },
              { icon: Layers, name: 'Releases', text: 'Test cases and defects for each version' }
            ].map((level, i) => (
              <li key={level.name} className="flex flex-col lg:flex-row items-center gap-3 flex-1">
                {i > 0 && <ArrowRight size={18} aria-hidden="true" className={`flex-shrink-0 rotate-90 lg:rotate-0 ${isLight ? 'text-slate-400' : 'text-slate-500'}`} />}
                <div className={`w-full h-full flex items-center gap-3 border rounded-xl p-4 ${
                  i === 0
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : isLight ? 'bg-slate-50 border-slate-200 text-slate-900' : 'bg-slate-800 border-slate-700 text-white'
                }`}>
                  <level.icon size={22} className="flex-shrink-0" />
                  <div>
                    <div className="font-bold text-sm">{level.name}</div>
                    <div className={`text-xs mt-0.5 ${i === 0 ? 'text-blue-50' : isLight ? 'text-slate-600' : 'text-slate-400'}`}>{level.text}</div>
                  </div>
                </div>
              </li>
            ))}
          </ol>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { icon: Users, title: 'Control your users', text: 'Invite people by email, choose their role, and remove them from every workspace at once when they leave.' },
              { icon: Settings, title: 'Control your settings', text: 'Create your own roles, choose what each one can see, and apply the same settings to every workspace.' },
              { icon: Activity, title: 'Monitor activity', text: 'See who changed what and when in the audit log, across all workspaces of your organization.' }
            ].map(card => (
              <div key={card.title} className={`border rounded-2xl p-7 ${isLight ? 'bg-white border-slate-200/90 shadow-xs' : 'bg-slate-800/70 border-slate-700'}`}>
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-5 border ${
                  isLight ? 'bg-blue-50 border-blue-200 text-blue-600' : 'bg-blue-900/30 border-blue-700/50 text-blue-400'
                }`}>
                  <card.icon size={22} />
                </div>
                <h3 className={`text-lg font-bold mb-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>{card.title}</h3>
                <p className={`text-sm leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{card.text}</p>
              </div>
            ))}
          </div>
          <p className={`mt-6 text-center text-sm ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            Admins own every workspace in the organization, including ones that colleagues create. You can have several admins.
          </p>
        </div>
      </section>

      {/* Core Capabilities Section */}
      <section id="capabilities" className="py-14 md:py-20 w-full max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14">
        <div className="text-center max-w-5xl mx-auto mb-12">
          <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold mb-4 border ${
            isLight ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-slate-800 border-slate-700 text-blue-400'
          }`}>
            <Layers size={14} />
            <span>Platform Capabilities</span>
          </div>
          <h2 className={`text-3xl sm:text-4xl font-extrabold tracking-tight ${
            isLight ? 'text-slate-900' : 'text-white'
          }`}>
            Engineered for High-Velocity QA & Strict Governance
          </h2>
          <p className={`mt-4 text-base ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
            Everything your engineering and quality assurance team needs to manage testing lifecycles at enterprise scale.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Card 1 */}
          <div className={`border rounded-2xl p-7 transition-all ${
            isLight 
              ? 'bg-white border-slate-200/90 shadow-xs hover:shadow-md hover:border-blue-400' 
              : 'bg-slate-800/70 border-slate-700 hover:border-slate-600'
          }`}>
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-5 border ${
              isLight ? 'bg-blue-50 border-blue-200 text-blue-600' : 'bg-blue-900/30 border-blue-700/50 text-blue-400'
            }`}>
              <Briefcase size={22} />
            </div>
            <h3 className={`text-lg font-bold mb-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
              Separate Workspaces & Roles
            </h3>
            <p className={`text-sm leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Create a workspace for each client or department. Make each person an Owner, Member or Viewer, or create your own roles. People only see the workspaces they belong to.
            </p>
          </div>

          {/* Card 2 */}
          <div className={`border rounded-2xl p-7 transition-all ${
            isLight 
              ? 'bg-white border-slate-200/90 shadow-xs hover:shadow-md hover:border-indigo-400' 
              : 'bg-slate-800/70 border-slate-700 hover:border-slate-600'
          }`}>
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-5 border ${
              isLight ? 'bg-indigo-50 border-indigo-200 text-indigo-600' : 'bg-indigo-900/30 border-indigo-700/50 text-indigo-400'
            }`}>
              <Folder size={22} />
            </div>
            <h3 className={`text-lg font-bold mb-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
              Hierarchical Projects & Releases
            </h3>
            <p className={`text-sm leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Structure test suites by products, functional modules, and deployment releases. Dynamically filter metrics across Workspaces, Projects, and Releases on the dashboard.
            </p>
          </div>

          {/* Card 3 */}
          <div className={`border rounded-2xl p-7 transition-all ${
            isLight 
              ? 'bg-white border-slate-200/90 shadow-xs hover:shadow-md hover:border-emerald-400' 
              : 'bg-slate-800/70 border-slate-700 hover:border-slate-600'
          }`}>
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-5 border ${
              isLight ? 'bg-emerald-50 border-emerald-200 text-emerald-600' : 'bg-emerald-900/30 border-emerald-700/50 text-emerald-400'
            }`}>
              <FileSpreadsheet size={22} />
            </div>
            <h3 className={`text-lg font-bold mb-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
              Excel & CSV Bulk Integration
            </h3>
            <p className={`text-sm leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Import hundreds of test cases or defects from Excel or CSV. Export them again at any time, or download a template to start from.
            </p>
          </div>

          {/* Card 4 */}
          <div className={`border rounded-2xl p-7 transition-all ${
            isLight 
              ? 'bg-white border-slate-200/90 shadow-xs hover:shadow-md hover:border-rose-400' 
              : 'bg-slate-800/70 border-slate-700 hover:border-slate-600'
          }`}>
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-5 border ${
              isLight ? 'bg-rose-50 border-rose-200 text-rose-600' : 'bg-rose-900/30 border-rose-700/50 text-rose-400'
            }`}>
              <Bug size={22} />
            </div>
            <h3 className={`text-lg font-bold mb-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
              Defect Tracking & Screenshots
            </h3>
            <p className={`text-sm leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Report defects with severity, priority, steps, an assignee and screenshots, and link them to the test case that failed.
            </p>
          </div>

          {/* Card 5 */}
          <div className={`border rounded-2xl p-7 transition-all ${
            isLight 
              ? 'bg-white border-slate-200/90 shadow-xs hover:shadow-md hover:border-amber-400' 
              : 'bg-slate-800/70 border-slate-700 hover:border-slate-600'
          }`}>
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-5 border ${
              isLight ? 'bg-amber-50 border-amber-200 text-amber-600' : 'bg-amber-900/30 border-amber-700/50 text-amber-400'
            }`}>
              <Activity size={22} />
            </div>
            <h3 className={`text-lg font-bold mb-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
              Live Execution & Metrics
            </h3>
            <p className={`text-sm leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Mark test results as Passed, Failed, or Blocked with instant pass-rate updates. Gain visibility into defect backlogs and release readiness in real time.
            </p>
          </div>

          {/* Card 6 */}
          <div className={`border rounded-2xl p-7 transition-all ${
            isLight 
              ? 'bg-white border-slate-200/90 shadow-xs hover:shadow-md hover:border-teal-400' 
              : 'bg-slate-800/70 border-slate-700 hover:border-slate-600'
          }`}>
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-5 border ${
              isLight ? 'bg-teal-50 border-teal-200 text-teal-600' : 'bg-teal-900/30 border-teal-700/50 text-teal-400'
            }`}>
              <ShieldCheck size={22} />
            </div>
            <h3 className={`text-lg font-bold mb-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
              Protected Audit Log
            </h3>
            <p className={`text-sm leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              The database records every data change with the person and time, and links entries with SHA-256 so edits can be detected. Export it as CSV or JSON for an auditor.
            </p>
          </div>
        </div>
      </section>

      {/* 6-Step Workflow Guide with Lighter, Crisp Styling */}
      <section id="workflow-steps" className={`py-14 md:py-20 border-y transition-colors ${
        isLight ? 'bg-slate-100/60 border-slate-200' : 'bg-slate-800/40 border-slate-800'
      }`}>
        <div className="w-full max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14">
          <div className="text-center max-w-5xl mx-auto mb-12">
            <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold mb-4 border ${
              isLight ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-slate-800 border-slate-700 text-blue-400'
            }`}>
              <CheckCircle2 size={14} />
              <span>Step-by-Step Usage Guide</span>
            </div>
            <h2 className={`text-3xl sm:text-4xl font-extrabold tracking-tight ${
              isLight ? 'text-slate-900' : 'text-white'
            }`}>
              How QA Buddy Works in 6 Clear Steps
            </h2>
            <p className={`mt-4 text-base ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
              From creating your organization to release sign-off, here is how modern engineering teams use QA Buddy.
            </p>
          </div>

          <div className="grid gap-5 xl:grid-cols-3">
            {/* Step 1 */}
            <div className={`border rounded-2xl p-6 flex flex-col md:flex-row xl:flex-col items-start gap-5 transition-all ${
              isLight 
                ? 'bg-white border-slate-200/90 shadow-xs hover:border-blue-400' 
                : 'bg-slate-800/80 border-slate-700 hover:border-blue-500/40'
            }`}>
              <div className="w-12 h-12 rounded-xl bg-blue-600 text-white font-extrabold text-lg flex items-center justify-center flex-shrink-0 shadow-md shadow-blue-600/25">
                01
              </div>
              <div className="flex-1 xl:flex xl:flex-col">
                <h3 className={`text-xl font-bold mb-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  Create Your Organization
                </h3>
                <p className={`text-sm leading-relaxed mb-4 xl:flex-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Sign up with your organization's name. You become its admin, and manage its people, workspaces and settings yourself.
                </p>
                <div className={`inline-flex items-center gap-2 text-xs font-mono px-3 py-1.5 rounded-lg border xl:self-start ${
                  isLight ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-blue-950/60 text-blue-400 border-blue-900/60'
                }`}>
                  <UserPlus size={12} className="flex-shrink-0" /> Home &gt; Start Free Workspace
                </div>
              </div>
            </div>

            {/* Step 2 */}
            <div className={`border rounded-2xl p-6 flex flex-col md:flex-row xl:flex-col items-start gap-5 transition-all ${
              isLight 
                ? 'bg-white border-slate-200/90 shadow-xs hover:border-blue-400' 
                : 'bg-slate-800/80 border-slate-700 hover:border-blue-500/40'
            }`}>
              <div className="w-12 h-12 rounded-xl bg-blue-600 text-white font-extrabold text-lg flex items-center justify-center flex-shrink-0 shadow-md shadow-blue-600/25">
                02
              </div>
              <div className="flex-1 xl:flex xl:flex-col">
                <h3 className={`text-xl font-bold mb-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  Create Workspace & Invite Team Members
                </h3>
                <p className={`text-sm leading-relaxed mb-4 xl:flex-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Create a workspace, then invite people by email and choose their role: Owner, Member, Viewer or your own. They open the link in the email, set a password and join with that role.
                </p>
                <div className={`inline-flex items-center gap-2 text-xs font-mono px-3 py-1.5 rounded-lg border xl:self-start ${
                  isLight ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-blue-950/60 text-blue-400 border-blue-900/60'
                }`}>
                  <Users size={12} className="flex-shrink-0" /> Workspace &gt; Send Email Invite
                </div>
              </div>
            </div>

            {/* Step 3 */}
            <div className={`border rounded-2xl p-6 flex flex-col md:flex-row xl:flex-col items-start gap-5 transition-all ${
              isLight 
                ? 'bg-white border-slate-200/90 shadow-xs hover:border-indigo-400' 
                : 'bg-slate-800/80 border-slate-700 hover:border-indigo-500/40'
            }`}>
              <div className="w-12 h-12 rounded-xl bg-indigo-600 text-white font-extrabold text-lg flex items-center justify-center flex-shrink-0 shadow-md shadow-indigo-600/25">
                03
              </div>
              <div className="flex-1 xl:flex xl:flex-col">
                <h3 className={`text-xl font-bold mb-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  Structure Projects & Release Cycles
                </h3>
                <p className={`text-sm leading-relaxed mb-4 xl:flex-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Organize your quality assurance efforts by Project (e.g. Mobile App, Billing Gateway) and define release cycles (e.g. v2.4.0 Release, Sprint 14). Releases group test cases and defects into distinct milestone containers.
                </p>
                <div className={`inline-flex items-center gap-2 text-xs font-mono px-3 py-1.5 rounded-lg border xl:self-start ${
                  isLight ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-indigo-950/60 text-indigo-400 border-indigo-900/60'
                }`}>
                  <Folder size={12} className="flex-shrink-0" /> Projects &gt; New Project &gt; Add
                </div>
              </div>
            </div>

            {/* Step 4 */}
            <div className={`border rounded-2xl p-6 flex flex-col md:flex-row xl:flex-col items-start gap-5 transition-all ${
              isLight 
                ? 'bg-white border-slate-200/90 shadow-xs hover:border-emerald-400' 
                : 'bg-slate-800/80 border-slate-700 hover:border-emerald-500/40'
            }`}>
              <div className="w-12 h-12 rounded-xl bg-emerald-600 text-white font-extrabold text-lg flex items-center justify-center flex-shrink-0 shadow-md shadow-emerald-600/25">
                04
              </div>
              <div className="flex-1 xl:flex xl:flex-col">
                <h3 className={`text-xl font-bold mb-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  Author or Bulk-Import Test Cases
                </h3>
                <p className={`text-sm leading-relaxed mb-4 xl:flex-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Write test cases with steps, expected results and an assignee. Or import existing ones from an Excel (.xlsx) or CSV file.
                </p>
                <div className={`inline-flex items-center gap-2 text-xs font-mono px-3 py-1.5 rounded-lg border xl:self-start ${
                  isLight ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-emerald-950/60 text-emerald-400 border-emerald-900/60'
                }`}>
                  <FileSpreadsheet size={12} className="flex-shrink-0" /> Release &gt; Test Cases &gt; Import
                </div>
              </div>
            </div>

            {/* Step 5 */}
            <div className={`border rounded-2xl p-6 flex flex-col md:flex-row xl:flex-col items-start gap-5 transition-all ${
              isLight 
                ? 'bg-white border-slate-200/90 shadow-xs hover:border-amber-400' 
                : 'bg-slate-800/80 border-slate-700 hover:border-amber-500/40'
            }`}>
              <div className="w-12 h-12 rounded-xl bg-amber-600 text-white font-extrabold text-lg flex items-center justify-center flex-shrink-0 shadow-md shadow-amber-600/25">
                05
              </div>
              <div className="flex-1 xl:flex xl:flex-col">
                <h3 className={`text-xl font-bold mb-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  Execute Test Runs & File Defects
                </h3>
                <p className={`text-sm leading-relaxed mb-4 xl:flex-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Mark each test case as Passed, Failed or Blocked. If one fails, report a defect with severity, steps and screenshots. Follow it from Open through Ready for Test to Resolved and Closed.
                </p>
                <div className={`inline-flex items-center gap-2 text-xs font-mono px-3 py-1.5 rounded-lg border xl:self-start ${
                  isLight ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-amber-950/60 text-amber-400 border-amber-900/60'
                }`}>
                  <Bug size={12} className="flex-shrink-0" /> Release &gt; Defects &gt; Report Defect
                </div>
              </div>
            </div>

            {/* Step 6 */}
            <div className={`border rounded-2xl p-6 flex flex-col md:flex-row xl:flex-col items-start gap-5 transition-all ${
              isLight 
                ? 'bg-white border-slate-200/90 shadow-xs hover:border-purple-400' 
                : 'bg-slate-800/80 border-slate-700 hover:border-purple-500/40'
            }`}>
              <div className="w-12 h-12 rounded-xl bg-purple-600 text-white font-extrabold text-lg flex items-center justify-center flex-shrink-0 shadow-md shadow-purple-600/25">
                06
              </div>
              <div className="flex-1 xl:flex xl:flex-col">
                <h3 className={`text-xl font-bold mb-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  Review Results & Export the Audit Log
                </h3>
                <p className={`text-sm leading-relaxed mb-4 xl:flex-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Filter the Dashboard by workspace, project and release to see pass rates and open defects. On the Compliance page, check that the audit log is intact and export it.
                </p>
                <div className={`inline-flex items-center gap-2 text-xs font-mono px-3 py-1.5 rounded-lg border xl:self-start ${
                  isLight ? 'bg-purple-50 text-purple-700 border-purple-200' : 'bg-purple-950/60 text-purple-400 border-purple-900/60'
                }`}>
                  <ShieldCheck size={12} className="flex-shrink-0" /> Compliance &gt; Export CSV
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Security & International Standards Banner */}
      <section id="security" className="py-14 md:py-20 w-full max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14">
        <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 border border-slate-800 rounded-3xl p-8 sm:p-12 text-center md:text-left relative overflow-hidden shadow-2xl text-white">
          <div className="absolute right-0 top-0 w-96 h-96 bg-blue-500/15 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 grid lg:grid-cols-2 gap-x-16 items-center">
            <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 text-xs font-semibold mb-6 border border-blue-400/30">
              <ShieldCheck size={14} className="text-emerald-400" />
              <span>Security</span>
            </div>

            <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
              Security Controls That Support Your Compliance Work
            </h2>

            <p className="mt-4 text-base text-slate-300 leading-relaxed">
              These controls help protect your data and support your own compliance work. QA Buddy itself is not certified.
            </p>

            <div className="flex flex-wrap justify-center md:justify-start gap-4 mt-8">
              {loading ? (
                <div className="w-48 h-10 bg-slate-800 rounded-xl animate-pulse" />
              ) : user ? (
                <>
                  <button
                    onClick={() => navigate('/dashboard')}
                    className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl text-sm transition-all shadow-lg shadow-blue-600/30 flex items-center gap-2 cursor-pointer"
                  >
                    Open Workspace Dashboard <ArrowRight size={16} />
                  </button>
                  <button
                    onClick={() => navigate('/compliance')}
                    className="px-6 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold rounded-xl text-sm transition-all flex items-center gap-2 cursor-pointer"
                  >
                    Compliance Center <ArrowRight size={16} />
                  </button>
                </>
              ) : (
                <button
                  onClick={() => openAuth('signup')}
                  className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl text-sm transition-all shadow-lg shadow-blue-600/30 flex items-center gap-2 cursor-pointer"
                >
                  Start Secure Workspace <ArrowRight size={16} />
                </button>
              )}
            </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mt-10 lg:mt-0 text-sm text-left font-semibold text-slate-200">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 size={16} className="text-emerald-400 flex-shrink-0" />
                <span>Audit log protected with SHA-256</span>
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle2 size={16} className="text-emerald-400 flex-shrink-0" />
                <span>Access by role, enforced in the database</span>
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle2 size={16} className="text-emerald-400 flex-shrink-0" />
                <span>Download or erase your personal data</span>
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle2 size={16} className="text-emerald-400 flex-shrink-0" />
                <span>Screen lock after inactivity</span>
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle2 size={16} className="text-emerald-400 flex-shrink-0" />
                <span>Two-step sign-in, required for admins and owners</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Creator / Built By Section */}
      <section
        id="creator"
        className={`py-14 border-t transition-colors ${
          isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900 border-slate-800'
        }`}
      >
        <div className="w-full max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14">
          <div className={`rounded-2xl border p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6 transition-all ${
            isLight
              ? 'bg-white border-slate-200 shadow-sm'
              : 'bg-slate-800/70 border-slate-700'
          }`}>
            {/* Clickable Clear Profile Photo */}
            <button
              type="button"
              onClick={() => setIsPhotoOpen(true)}
              className={`group flex-shrink-0 rounded-2xl overflow-hidden cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500 border-2 shadow-md transition-all hover:shadow-lg ${
                isLight
                  ? 'border-slate-200 hover:border-blue-400'
                  : 'border-slate-600 hover:border-blue-400'
              }`}
              title="Click to view full photo"
              aria-label="View full photo of Mohana Krishna Venkatesan"
            >
              <img
                src="/assets/aistudio/IMG-20261012-WA0007_6cacbfce.jpg"
                alt="Mohana Krishna Venkatesan"
                className="w-28 h-28 sm:w-32 sm:h-32 object-cover object-top block"
              />
            </button>

            <div className="flex-1 text-center sm:text-left">
              <p className={`text-xs font-semibold uppercase tracking-wider mb-1 ${
                isLight ? 'text-blue-600' : 'text-blue-400'
              }`}>
                Created By
              </p>
              <div className="flex items-center justify-center sm:justify-start gap-2.5">
                <h3 className={`text-2xl font-bold tracking-tight ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}>
                  Mohana Krishna Venkatesan
                </h3>
                <a
                  href="https://www.linkedin.com/in/mohana-krishna-venkatesan-b94022191/"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="LinkedIn Profile"
                  aria-label="LinkedIn Profile"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#0A66C2] hover:bg-[#004182] text-white transition-colors shadow-sm flex-shrink-0"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M19 3A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V5A2 2 0 0 1 5 3H19M18.5 18.5V13.2A3.26 3.26 0 0 0 15.24 9.94C14.39 9.94 13.4 10.46 12.92 11.24V10.13H10.13V18.5H12.92V13.57C12.92 12.8 13.54 12.17 14.31 12.17A1.4 1.4 0 0 1 15.71 13.57V18.5H18.5M6.88 8.56A1.68 1.68 0 0 0 8.56 6.88C8.56 5.95 7.81 5.19 6.88 5.19A1.69 1.69 0 0 0 5.19 6.88C5.19 7.81 5.95 8.56 6.88 8.56M8.27 18.5V10.13H5.5V18.5H8.27Z" />
                  </svg>
                </a>
              </div>
              <p className={`text-sm mt-2 leading-relaxed ${
                isLight ? 'text-slate-600' : 'text-slate-300'
              }`}>
                Designer and developer of QA Buddy — a unified quality management platform for test planning, execution tracking, defect traceability, and compliance auditing.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer with Lighter Styling */}
      <footer className={`border-t py-12 text-xs transition-colors ${
        isLight ? 'bg-white border-slate-200 text-slate-500' : 'bg-slate-950 border-slate-800 text-slate-400'
      }`}>
        <div className="w-full max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 bg-blue-600 rounded-md flex items-center justify-center text-white">
              <Beaker size={14} />
            </div>
            <span className={`font-bold text-sm ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
              QA Buddy
            </span>
            <span>· Enterprise Quality Management Platform</span>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <a href="#overview" className={`transition-colors ${isLight ? 'hover:text-slate-900' : 'hover:text-white'}`}>Overview</a>
            <a href="#capabilities" className={`transition-colors ${isLight ? 'hover:text-slate-900' : 'hover:text-white'}`}>Capabilities</a>
            <a href="#workflow-steps" className={`transition-colors ${isLight ? 'hover:text-slate-900' : 'hover:text-white'}`}>Steps</a>
            <a href="#security" className={`transition-colors ${isLight ? 'hover:text-slate-900' : 'hover:text-white'}`}>Security</a>
            <a
              href="https://www.linkedin.com/in/mohana-krishna-venkatesan-b94022191/"
              target="_blank"
              rel="noopener noreferrer"
              className={`transition-colors ${isLight ? 'hover:text-[#0A66C2]' : 'hover:text-blue-400'}`}
            >
              LinkedIn
            </a>
            {user ? (
              <>
                <button onClick={() => navigate('/dashboard')} className="hover:underline transition-colors cursor-pointer text-blue-600 font-semibold">
                  Dashboard
                </button>
                <button onClick={() => signOut()} className="hover:text-red-600 transition-colors cursor-pointer">
                  Sign Out
                </button>
              </>
            ) : !loading ? (
              <>
                <button onClick={() => openAuth('login')} className={`transition-colors cursor-pointer ${isLight ? 'hover:text-slate-900' : 'hover:text-white'}`}>
                  Sign In
                </button>
                <button onClick={() => openAuth('signup')} className={`transition-colors cursor-pointer ${isLight ? 'hover:text-slate-900' : 'hover:text-white'}`}>
                  Sign Up
                </button>
              </>
            ) : null}
          </div>
        </div>
      </footer>

      {/* Guest Authentication Modal (Sign In / Sign Up) - Never accessible or shown to logged-in users */}
      {!user && isAuthOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className={`w-full max-w-md border rounded-2xl shadow-2xl overflow-hidden p-6 sm:p-8 relative text-left transition-all ${
            isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-slate-800 text-white'
          }`}>
            <button
              onClick={() => setIsAuthOpen(false)}
              className={`absolute top-5 right-5 p-1 rounded-lg transition-colors cursor-pointer ${
                isLight ? 'text-slate-400 hover:text-slate-700 hover:bg-slate-100' : 'text-slate-400 hover:text-white'
              }`}
            >
              <X size={20} />
            </button>

            {/* Modal Brand */}
            <div className="flex items-center gap-2.5 mb-6">
              <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-white">
                <Beaker size={18} />
              </div>
              <span className={`font-bold text-lg ${isLight ? 'text-slate-900' : 'text-white'}`}>
                QA Buddy
              </span>
            </div>

            {/* Tabs for Sign In vs Sign Up */}
            {authMode !== 'forgot' && (
              <div className={`flex p-1 rounded-xl border mb-6 text-sm ${
                isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'
              }`}>
                <button
                  type="button"
                  onClick={() => { setAuthMode('signup'); setAuthError(''); }}
                  className={`flex-1 py-2 font-semibold rounded-lg transition-all cursor-pointer ${
                    authMode === 'signup' 
                      ? 'bg-blue-600 text-white shadow-xs' 
                      : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={() => { setAuthMode('login'); setAuthError(''); }}
                  className={`flex-1 py-2 font-semibold rounded-lg transition-all cursor-pointer ${
                    authMode === 'login' 
                      ? 'bg-blue-600 text-white shadow-xs' 
                      : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Sign In
                </button>
              </div>
            )}

            {authMode === 'forgot' && (
              <div className="mb-6">
                <h3 className={`text-xl font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>Reset Password</h3>
                <p className={`text-xs mt-1 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  We will send a password reset verification link to your email.
                </p>
              </div>
            )}

            {(authError || authContextError) && (
              <div className="mb-4 text-xs text-red-600 bg-red-50 border border-red-200 p-3 rounded-xl flex items-center gap-2">
                <AlertCircle size={16} className="flex-shrink-0 text-red-500" />
                <span>{authError || authContextError}</span>
              </div>
            )}

            {signUpSuccess && (
              <div className="mb-4 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 p-3.5 rounded-xl space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-emerald-700">
                  <Check size={14} /> Verification Link Sent
                </div>
                <div>We sent a confirmation link to <strong>{email}</strong>. Please confirm your email to activate your workspace access.</div>
              </div>
            )}

            {resetSent && (
              <div className="mb-4 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 p-3.5 rounded-xl space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-emerald-700">
                  <Check size={14} /> Reset Email Dispatched
                </div>
                <div>Password reset instructions have been sent to <strong>{email}</strong>.</div>
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authMode === 'signup' && (
                <div>
                  <label htmlFor="organization-name" className={`block text-xs font-semibold mb-1.5 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    Organization Name
                  </label>
                  <input
                    id="organization-name"
                    maxLength={100}
                    placeholder="Acme Corp"
                    value={organizationName}
                    onChange={e => setOrganizationName(e.target.value)}
                    className={`w-full px-3.5 py-2.5 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all border ${
                      isLight 
                        ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:bg-white' 
                        : 'bg-slate-950 border-slate-700 text-white placeholder-slate-500'
                    }`}
                  />
                  <p className={`mt-1 text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>You'll be its admin. Leave this empty if you were invited.</p>
                </div>
              )}
              <div>
                <label className={`block text-xs font-semibold mb-1.5 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  Work Email Address
                </label>
                <input
                  type="email"
                  required
                  placeholder="name@company.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className={`w-full px-3.5 py-2.5 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all border ${
                    isLight 
                      ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:bg-white' 
                      : 'bg-slate-950 border-slate-700 text-white placeholder-slate-500'
                  }`}
                />
              </div>

              {authMode !== 'forgot' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className={`block text-xs font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                      Password
                    </label>
                    {authMode === 'login' && (
                      <button
                        type="button"
                        onClick={() => { setAuthMode('forgot'); setAuthError(''); }}
                        className="text-xs text-blue-600 hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={authMode === 'signup' ? MIN_PASSWORD_LENGTH : undefined}
                      placeholder={authMode === 'signup' ? `At least ${MIN_PASSWORD_LENGTH} characters` : '••••••••'}
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 pr-10 transition-all border ${
                        isLight 
                          ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:bg-white' 
                          : 'bg-slate-950 border-slate-700 text-white placeholder-slate-500'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className={`absolute inset-y-0 right-0 pr-3 flex items-center transition-colors cursor-pointer ${
                        isLight ? 'text-slate-400 hover:text-slate-600' : 'text-slate-500 hover:text-slate-300'
                      }`}
                      tabIndex={-1}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold rounded-xl text-sm transition-all shadow-md shadow-blue-600/25 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 mt-2"
              >
                {authLoading ? (
                  <span>Processing...</span>
                ) : authMode === 'signup' ? (
                  <>
                    <UserPlus size={16} /> Create Free Workspace Account
                  </>
                ) : authMode === 'login' ? (
                  <>
                    <LogIn size={16} /> Sign In to Workspace
                  </>
                ) : (
                  <>
                    <KeyRound size={16} /> Send Password Reset Email
                  </>
                )}
              </button>

              {authMode === 'forgot' && (
                <button
                  type="button"
                  onClick={() => { setAuthMode('login'); setAuthError(''); setResetSent(false); }}
                  className={`w-full py-2.5 text-xs font-semibold transition-colors cursor-pointer text-center block ${
                    isLight ? 'text-slate-500 hover:text-slate-800' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Back to Sign In
                </button>
              )}
            </form>

            <div className={`mt-6 pt-5 border-t text-center text-xs ${
              isLight ? 'border-slate-200 text-slate-500' : 'border-slate-800 text-slate-500'
            }`}>
              By continuing, you agree to QA Buddy security policies and privacy terms.
            </div>
          </div>
        </div>
      )}

      {/* Creator Photo Lightbox Modal */}
      {isPhotoOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4"
          onClick={() => setIsPhotoOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Mohana Krishna Venkatesan photo"
        >
          <button
            type="button"
            onClick={() => setIsPhotoOpen(false)}
            className="absolute top-5 right-5 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            aria-label="Close photo"
          >
            <X size={22} />
          </button>
          <img
            src="/assets/aistudio/IMG-20261012-WA0007_6cacbfce.jpg"
            alt="Mohana Krishna Venkatesan"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-[90vw] w-auto h-auto rounded-2xl shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
