const fs = require('fs');
let content = fs.readFileSync('src/pages/Login.tsx', 'utf8');

// We need to add resetPassword to useAuth
content = content.replace("const { user, signIn, signUp, error, loading } = useAuth();", "const { user, signIn, signUp, resetPassword, error, loading } = useAuth();");

// Add state for forgotPassword mode
content = content.replace("const [isSignUp, setIsSignUp] = useState(false);", "const [isSignUp, setIsSignUp] = useState(false);\n  const [isForgotPassword, setIsForgotPassword] = useState(false);\n  const [resetSent, setResetSent] = useState(false);");

// Update handleSubmit to handle forgot password
const oldSubmit = `    try {
      if (isSignUp) {
        const data = await signUp(email, password);
        if (data?.user && !data.session) {
          setSignUpSuccess(true);
        }
      } else {
        await signIn(email, password);
      }
    } catch (err: any) {
      setAuthError(err.message || 'Authentication failed');
    }`;

const newSubmit = `    try {
      if (isForgotPassword) {
        await resetPassword(email);
        setResetSent(true);
      } else if (isSignUp) {
        const data = await signUp(email, password);
        if (data?.user && !data.session) {
          setSignUpSuccess(true);
        }
      } else {
        await signIn(email, password);
      }
    } catch (err: any) {
      setAuthError(err.message || 'Authentication failed');
    }`;
content = content.replace(oldSubmit, newSubmit);

// Update JSX to show the forgot password form
const oldFormStart = `<form onSubmit={handleSubmit} className="space-y-4 text-left">`;
const newFormStart = `
        {resetSent && (
          <div className="bg-green-50 text-green-700 p-3 rounded-md text-sm mb-6 text-left border border-green-100">
            <strong>Check your email!</strong> We sent a password reset link to {email}.
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4 text-left">`;
content = content.replace(oldFormStart, newFormStart);

const oldPasswordBlock = `          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
            <div className="relative">
              <input 
                type={showPassword ? "text" : "password"} 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500 pr-10"
                required 
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 transition-colors"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>`;
          
const newPasswordBlock = `          {!isForgotPassword && (
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-sm font-medium text-slate-700">Password</label>
                {!isSignUp && (
                  <button type="button" onClick={() => setIsForgotPassword(true)} className="text-xs text-blue-600 hover:underline">
                    Forgot Password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input 
                  type={showPassword ? "text" : "password"} 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500 pr-10"
                  required={!isForgotPassword} 
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 transition-colors"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
          )}`;
          
content = content.replace(oldPasswordBlock, newPasswordBlock);

const oldSubmitBtn = `<button
            type="submit"
            className="w-full bg-slate-900 hover:bg-slate-800 text-white font-medium py-2.5 px-4 rounded-md transition-colors flex items-center justify-center mt-2"
          >
            {isSignUp ? <UserPlus size={18} className="mr-2" /> : <LogIn size={18} className="mr-2" />}
            {isSignUp ? 'Sign up' : 'Sign in'}
          </button>`;
          
const newSubmitBtn = `<button
            type="submit"
            className="w-full bg-slate-900 hover:bg-slate-800 text-white font-medium py-2.5 px-4 rounded-md transition-colors flex items-center justify-center mt-2"
          >
            {isForgotPassword ? null : isSignUp ? <UserPlus size={18} className="mr-2" /> : <LogIn size={18} className="mr-2" />}
            {isForgotPassword ? 'Send Reset Link' : isSignUp ? 'Sign up' : 'Sign in'}
          </button>
          {isForgotPassword && (
            <button
              type="button"
              onClick={() => { setIsForgotPassword(false); setResetSent(false); setAuthError(''); }}
              className="w-full bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 font-medium py-2.5 px-4 rounded-md transition-colors flex items-center justify-center mt-2"
            >
              Back to Login
            </button>
          )}`;
          
content = content.replace(oldSubmitBtn, newSubmitBtn);

fs.writeFileSync('src/pages/Login.tsx', content);
