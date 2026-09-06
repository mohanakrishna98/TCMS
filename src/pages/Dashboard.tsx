import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQA } from '../context/QAContext';
import { useAuth } from '../context/AuthContext';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Legend } from 'recharts';
import { CheckCircle2, XCircle, AlertTriangle, ListTodo, ShieldAlert } from 'lucide-react';

export default function Dashboard() {
  const { testCases, defects, releases, updateRelease } = useQA();
  const { releaseId } = useParams();
  const { profile } = useAuth();
  
  const canViewTestCases = profile?.permissions?.viewTestCases !== false;
  const canViewDefects = profile?.permissions?.viewDefects !== false;

  const [isEditingPlan, setIsEditingPlan] = useState(false);
  const [planText, setPlanText] = useState('');

  // Filter by release if releaseId is present
  const activeTestCases = releaseId ? testCases.filter(tc => tc.releaseId === releaseId) : testCases;
  const activeDefects = releaseId ? defects.filter(d => d.releaseId === releaseId) : defects;
  const currentRelease = releaseId ? releases.find(r => r.id === releaseId) : null;

  // Sync plan text when release changes
  React.useEffect(() => {
    if (currentRelease) {
      setPlanText(currentRelease.testPlan || '');
    }
  }, [currentRelease]);

  const handleSavePlan = () => {
    if (currentRelease) {
      updateRelease(currentRelease.id, { testPlan: planText });
      setIsEditingPlan(false);
    }
  };

  // Stats calculation
  const totalCases = activeTestCases.length;
  const passedCases = activeTestCases.filter(tc => tc.status === 'Passed').length;
  const failedCases = activeTestCases.filter(tc => tc.status === 'Failed').length;
  const blockedCases = activeTestCases.filter(tc => tc.status === 'Blocked').length;
  const untestedCases = activeTestCases.filter(tc => tc.status === 'Untested').length;
  
  const passRate = totalCases > 0 ? Math.round((passedCases / totalCases) * 100) : 0;
  
  const openDefects = activeDefects.filter(d => d.status === 'Open' || d.status === 'In Progress').length;
  const criticalDefects = activeDefects.filter(d => (d.status === 'Open' || d.status === 'In Progress') && d.severity === 'Critical').length;

  // Chart Data
  const statusData = [
    { name: 'Passed', value: passedCases, color: '#22c55e' },
    { name: 'Failed', value: failedCases, color: '#ef4444' },
    { name: 'Blocked', value: blockedCases, color: '#f59e0b' },
    { name: 'Untested', value: untestedCases, color: '#94a3b8' },
  ].filter(d => d.value > 0);

  const severityData = [
    { name: 'Minor', value: activeDefects.filter(d => d.severity === 'Minor' && d.status !== 'Closed').length },
    { name: 'Major', value: activeDefects.filter(d => d.severity === 'Major' && d.status !== 'Closed').length },
    { name: 'Critical', value: activeDefects.filter(d => d.severity === 'Critical' && d.status !== 'Closed').length },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-800">
          {currentRelease ? 'Test Planning Overview' : 'System Overview'}
        </h1>
        <p className="text-sm text-slate-500 mt-1">Overview of test execution and active defects.</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {canViewTestCases && (
          <>
            <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4">
              <div className="text-slate-500 text-xs font-semibold uppercase mb-2">Total Test Cases</div>
              <div className="text-3xl font-bold text-slate-800">{totalCases}</div>
              <div className="text-xs text-slate-500 mt-2">All configured suites</div>
            </div>
            
            <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4">
              <div className="text-slate-500 text-xs font-semibold uppercase mb-2">Pass Rate</div>
              <div className="text-3xl font-bold text-slate-800">{passRate}%</div>
              <div className="w-full h-2 bg-slate-100 rounded-full mt-3">
                <div className="h-full bg-green-500 rounded-full" style={{ width: `${passRate}%` }}></div>
              </div>
            </div>
          </>
        )}

        {canViewDefects && (
          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4">
            <div className="text-slate-500 text-xs font-semibold uppercase mb-2">Active Defects</div>
            <div className="text-3xl font-bold text-red-500">{openDefects}</div>
            <div className="text-xs text-slate-500 mt-2">{criticalDefects} Critical • {openDefects - criticalDefects} Others</div>
          </div>
        )}

        {canViewTestCases && (
          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4">
            <div className="text-slate-500 text-xs font-semibold uppercase mb-2">Blocked Cases</div>
            <div className="text-3xl font-bold text-amber-500">{blockedCases}</div>
            <div className="text-xs text-slate-500 mt-2">Requires immediate attention</div>
          </div>
        )}
      </div>

      {/* Test Plan Document Section */}
      {currentRelease && (
        <div className="bg-white rounded-lg shadow-sm border border-slate-200">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="font-semibold text-slate-800">Test Plan Document</h3>
            {!isEditingPlan ? (
              <button 
                onClick={() => setIsEditingPlan(true)}
                className="text-sm text-blue-600 hover:text-blue-700 font-medium"
              >
                Edit Plan
              </button>
            ) : (
              <div className="flex gap-2">
                <button 
                  onClick={() => setIsEditingPlan(false)}
                  className="text-sm text-slate-500 hover:text-slate-700 font-medium"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleSavePlan}
                  className="text-sm bg-blue-50 text-blue-600 hover:bg-blue-100 px-3 py-1 rounded-md font-medium"
                >
                  Save Plan
                </button>
              </div>
            )}
          </div>
          <div className="p-4">
            {isEditingPlan ? (
              <textarea
                value={planText}
                onChange={(e) => setPlanText(e.target.value)}
                placeholder="Enter test plan details, methodology, and scope here..."
                className="w-full h-48 p-3 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            ) : (
              <div className="prose prose-sm max-w-none text-slate-700 whitespace-pre-wrap min-h-[4rem]">
                {currentRelease.testPlan ? (
                  currentRelease.testPlan
                ) : (
                  <span className="text-slate-400 italic">No test plan documented yet. Click 'Edit Plan' to add one.</span>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {canViewTestCases && (
          <div className="bg-white rounded-lg shadow-sm border border-slate-200 flex flex-col">
            <div className="p-4 border-b border-slate-100 font-semibold text-slate-800">Test Execution Status</div>
            <div className="h-64 p-4">
              {totalCases > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {statusData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <RechartsTooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-slate-400">No test data available</div>
              )}
            </div>
          </div>
        )}

        {canViewDefects && (
          <div className="bg-white rounded-lg shadow-sm border border-slate-200 flex flex-col">
            <div className="p-4 border-b border-slate-100 font-semibold text-slate-800">Active Defects by Severity</div>
            <div className="h-64 p-4">
              {openDefects > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={severityData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} />
                    <YAxis axisLine={false} tickLine={false} allowDecimals={false} />
                    <RechartsTooltip cursor={{ fill: '#f3f4f6' }} />
                    <Bar dataKey="value" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-slate-400">No active defects</div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
