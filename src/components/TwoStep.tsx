import React, { useEffect, useState } from 'react';
import { ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWorkspaceRole } from '../hooks/useWorkspaceRole';
import { logAppEvent } from '../lib/auditLogger';
import { AuthenticatorDevice, listDevices, removeDevice, startDevice, verifyCode } from '../lib/twoStep';
import ConfirmModal from './ConfirmModal';

const primaryButton = 'w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold py-2.5 px-4 rounded-lg text-sm transition-colors cursor-pointer';

function FullPage({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  const { signOut } = useAuth();
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-8">
      <div className="max-w-md w-full bg-white rounded-xl shadow-sm border border-slate-200 p-8">
        <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-6">
          <ShieldCheck size={32} />
        </div>
        <h1 className="text-2xl font-bold text-slate-900 mb-2 text-center">{title}</h1>
        <p className="text-slate-500 mb-6 text-sm text-center">{text}</p>
        {children}
        <button type="button" onClick={signOut} className="w-full mt-4 text-sm text-slate-500 hover:text-slate-700 cursor-pointer">
          Sign out
        </button>
      </div>
    </div>
  );
}

function CodeForm({ button, onCode }: { button: string; onCode: (code: string) => Promise<void> }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setChecking(true);
    try {
      await onCode(code);
    } catch (err: any) {
      setError(err.message || 'Could not check the code. Please try again.');
      setCode('');
    } finally {
      setChecking(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block text-sm font-medium text-slate-700">
        6-digit code
        <input
          value={code}
          onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="123456"
          autoFocus
          className="mt-1 w-full px-3 py-2.5 border border-slate-300 rounded-lg text-center text-lg tracking-[0.4em] font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </label>
      {error && <div role="alert" className="bg-red-50 text-red-600 p-3 rounded-lg text-sm border border-red-100">{error}</div>}
      <button type="submit" disabled={checking || code.length !== 6} className={primaryButton}>
        {checking ? 'Checking...' : button}
      </button>
    </form>
  );
}

/** Shown after the password, when the account has two-step sign-in. */
export function TwoStepCode() {
  const handleCode = async (code: string) => {
    try {
      const devices = await listDevices();
      await verifyCode(devices.map(d => d.id), code);
    } catch (err) {
      logAppEvent('AUTH_TWO_STEP_FAILED', 'authentication', 'warn', {});
      throw err;
    }
    logAppEvent('AUTH_TWO_STEP_PASSED', 'authentication', 'info', {});
  };

  return (
    <FullPage title="Enter your code" text="Open your authenticator app and enter the code it shows for QA Buddy.">
      <CodeForm button="Continue" onCode={handleCode} />
      <p className="mt-4 text-xs text-slate-500 text-center">Lost your phone? Ask the person who manages QA Buddy to reset two-step sign-in for you.</p>
    </FullPage>
  );
}

function AddDevice({ name, onDone, onFailed }: { name: string; onDone: () => void; onFailed?: (failed: boolean) => void }) {
  const [device, setDevice] = useState<{ id: string; qrCode: string; secret: string } | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  const start = async () => {
    setError('');
    setStarting(true);
    try {
      setDevice(await startDevice(name));
      onFailed?.(false);
    } catch (err: any) {
      setError(err.message || 'Could not start the setup.');
      onFailed?.(true);
    } finally {
      setStarting(false);
    }
  };

  if (!device) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-600">You need an authenticator app on your phone, such as Google Authenticator, Microsoft Authenticator or 1Password.</p>
        {error && <div role="alert" className="bg-red-50 text-red-600 p-3 rounded-lg text-sm border border-red-100">{error}</div>}
        <button type="button" onClick={start} disabled={starting} className={primaryButton}>
          {starting ? 'Starting...' : 'Show QR code'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">1. In your authenticator app, add an account and scan this code.</p>
      <img src={device.qrCode} alt="QR code for your authenticator app" className="w-44 h-44 mx-auto border border-slate-200 rounded-lg p-2 bg-white" />
      <p className="text-xs text-slate-500 text-center">
        Can't scan it? Enter this key in the app:
        <span className="block mt-1 font-mono text-slate-700 break-all select-all">{device.secret}</span>
      </p>
      <p className="text-sm text-slate-600">2. Enter the code the app shows.</p>
      <CodeForm
        button="Turn on"
        onCode={async code => {
          await verifyCode([device.id], code);
          logAppEvent('AUTH_TWO_STEP_DEVICE_ADDED', 'authentication', 'info', { device: name });
          onDone();
        }}
      />
    </div>
  );
}

/** Workspace owners must set up two-step sign-in before they can use the app. */
export function RequireTwoStepForOwners({ children }: { children: React.ReactNode }) {
  const { twoStepEnabled } = useAuth();
  const { ownedTeams, isOrganizationAdmin } = useWorkspaceRole();
  const [failed, setFailed] = useState(false);
  const [skipped, setSkipped] = useState(false);

  if (twoStepEnabled || skipped || (ownedTeams.length === 0 && !isOrganizationAdmin)) return <>{children}</>;

  return (
    <FullPage title="Set up two-step sign-in" text="You manage a workspace or organization, so your account needs a code from your phone as well as your password.">
      <AddDevice name="Main device" onDone={() => {}} onFailed={setFailed} />
      {/* If Supabase can't add a device, the owner must not be locked out */}
      {failed && (
        <button type="button" onClick={() => setSkipped(true)} className="w-full mt-3 text-sm font-semibold text-blue-600 hover:text-blue-700 cursor-pointer">
          Continue without it for now
        </button>
      )}
    </FullPage>
  );
}

/** The two-step sign-in section on the Profile page. */
export function TwoStepSettings() {
  const { ownedTeams, isOrganizationAdmin } = useWorkspaceRole();
  const isOwner = ownedTeams.length > 0 || isOrganizationAdmin;
  const [devices, setDevices] = useState<AuthenticatorDevice[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<AuthenticatorDevice | null>(null);
  const [error, setError] = useState('');

  const load = () => listDevices().then(setDevices).catch(err => setError(err.message));
  useEffect(() => { load(); }, []);

  const confirmRemove = async () => {
    if (!removing) return;
    const device = removing;
    setRemoving(null);
    setError('');
    try {
      await removeDevice(device.id);
      logAppEvent('AUTH_TWO_STEP_DEVICE_REMOVED', 'authentication', 'warn', { device: device.name });
      await load();
    } catch (err: any) {
      setError(err.message || 'Could not remove the device.');
    }
  };

  const isLast = devices?.length === 1;
  const nextName = devices?.some(d => d.name === 'Main device') ? `Backup device ${new Date().toISOString().slice(0, 16).replace('T', ' ')}` : 'Main device';

  return (
    <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-6 space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
          <Smartphone size={20} />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900">Two-step sign-in</h2>
          <p className="text-xs text-slate-500">Sign in with your password and a code from your phone. Required for organization admins and workspace owners.</p>
        </div>
      </div>

      {error && <div role="alert" className="bg-red-50 text-red-600 p-3 rounded-lg text-sm border border-red-100">{error}</div>}

      {devices?.map(d => (
        <div key={d.id} className="flex items-center justify-between gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
          <div>
            <div className="text-sm font-semibold text-slate-800">{d.name}</div>
            <div className="text-xs text-slate-500">Added {new Date(d.addedAt).toLocaleDateString()}</div>
          </div>
          {!(isOwner && isLast) && (
            <button type="button" onClick={() => setRemoving(d)} title={`Remove ${d.name}`} className="p-2 text-slate-400 hover:text-red-600 cursor-pointer">
              <Trash2 size={16} />
            </button>
          )}
        </div>
      ))}

      {devices && !adding && (
        <>
          <p className="text-sm text-slate-600">
            {devices.length === 0 && 'Two-step sign-in is off.'}
            {isLast && 'Two-step sign-in is on. Add a second device, so that you can still sign in if you lose your phone.'}
            {devices.length > 1 && 'Two-step sign-in is on. A code from any of these devices works.'}
          </p>
          <button type="button" onClick={() => setAdding(true)} className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold cursor-pointer">
            {devices.length === 0 ? 'Turn on two-step sign-in' : 'Add another device'}
          </button>
        </>
      )}

      {adding && (
        <div className="max-w-sm">
          <AddDevice name={nextName} onDone={() => { setAdding(false); load(); }} />
          <button type="button" onClick={() => setAdding(false)} className="w-full mt-3 text-sm text-slate-500 hover:text-slate-700 cursor-pointer">Cancel</button>
        </div>
      )}

      <ConfirmModal
        isOpen={!!removing}
        title={isLast ? 'Turn off two-step sign-in?' : 'Remove this device?'}
        message={isLast ? 'You will sign in with only your password.' : `Codes from "${removing?.name}" will stop working.`}
        confirmText={isLast ? 'Turn off' : 'Remove'}
        cancelText="Cancel"
        onConfirm={confirmRemove}
        onCancel={() => setRemoving(null)}
        variant="danger"
      />
    </div>
  );
}
