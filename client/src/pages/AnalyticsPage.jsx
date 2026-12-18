import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ListTodo,
  TrendingUp,
  Timer,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';

const tooltipStyle = {
  backgroundColor: '#141C30',
  border: '1px solid rgba(132, 153, 235, 0.35)',
  borderRadius: 10,
  color: '#FFFFFF',
  fontSize: 12.5,
};

export default function AnalyticsPage() {
  const { dataVersion } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [trendTab, setTrendTab] = useState('daily');

  const loadAnalytics = useCallback(async () => {
    try {
      setError('');
      const res = await api.getAnalytics();
      setData(res);
    } catch (err) {
      setError(err.message || 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics, dataVersion]);

  if (loading) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', minHeight: 320 }}>
        <div className="spinner" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="card">
        <h3>Analytics unavailable</h3>
        <p style={{ color: 'var(--silver-grey)', marginTop: 8 }}>{error}</p>
        <button type="button" className="btn btn-primary" style={{ marginTop: 12 }} onClick={loadAnalytics}>
          Retry
        </button>
      </div>
    );
  }

  const {
    summary,
    dailyProductivity,
    weeklyProductivity,
    monthlyProductivity,
    categoryDistribution,
    priorityDistribution,
  } = data;

  const trendSeries =
    trendTab === 'daily'
      ? dailyProductivity
      : trendTab === 'weekly'
        ? weeklyProductivity
        : monthlyProductivity;

  const metricCards = [
    { label: 'Total Created', value: summary.totalCreated, icon: ListTodo, color: '#8499EB', bg: 'rgba(132, 153, 235, 0.16)' },
    { label: 'Completed', value: summary.totalCompleted, icon: CheckCircle2, color: '#34D399', bg: 'rgba(52, 211, 153, 0.16)' },
    { label: 'Pending', value: summary.totalPending, icon: Clock, color: '#A18BEE', bg: 'rgba(161, 139, 238, 0.16)' },
    { label: 'Overdue', value: summary.totalOverdue, icon: AlertTriangle, color: '#F87171', bg: 'rgba(248, 113, 113, 0.16)' },
    { label: 'Completion Rate', value: `${summary.completionPercentage}%`, icon: TrendingUp, color: '#38BDF8', bg: 'rgba(56, 189, 248, 0.16)' },
    { label: 'Avg Completion', value: `${summary.averageCompletionHours}h`, icon: Timer, color: '#7775E7', bg: 'rgba(119, 117, 231, 0.2)' },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Productivity Analytics</h1>
          <p className="page-subtitle">Real-time performance metrics computed directly from your MongoDB task records</p>
        </div>
      </div>

      {/* KPI Strip */}
      <section className="kpi-grid">
        {metricCards.map((m) => {
          const Icon = m.icon;
          return (
            <div key={m.label} className="kpi-card" style={{ cursor: 'default' }}>
              <div className="kpi-top">
                <div className="kpi-icon" style={{ background: m.bg, color: m.color }}>
                  <Icon size={18} />
                </div>
              </div>
              <div className="kpi-value">{m.value}</div>
              <div className="kpi-label">{m.label}</div>
            </div>
          );
        })}
      </section>

      {/* Main Productivity Trend Chart */}
      <section className="card" style={{ marginBottom: 18 }}>
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <div>
            <h2 className="card-title">
              <BarChart3 size={17} color="#8499EB" />
              Completion Velocity ({trendTab === 'daily' ? 'Last 14 Days' : trendTab === 'weekly' ? 'Last 8 Weeks' : 'Last 6 Months'})
            </h2>
            <p className="card-subtitle">Track how consistently you close tasks relative to incoming workload</p>
          </div>
          <div className="tab-group">
            <button
              type="button"
              className={`tab-btn ${trendTab === 'daily' ? 'active' : ''}`}
              onClick={() => setTrendTab('daily')}
            >
              Daily
            </button>
            <button
              type="button"
              className={`tab-btn ${trendTab === 'weekly' ? 'active' : ''}`}
              onClick={() => setTrendTab('weekly')}
            >
              Weekly
            </button>
            <button
              type="button"
              className={`tab-btn ${trendTab === 'monthly' ? 'active' : ''}`}
              onClick={() => setTrendTab('monthly')}
            >
              Monthly
            </button>
          </div>
        </div>

        <div style={{ width: '100%', height: 290 }}>
          <ResponsiveContainer>
            <AreaChart data={trendSeries} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="analyticsCreated" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#8499EB" stopOpacity={0.38} />
                  <stop offset="95%" stopColor="#8499EB" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="analyticsCompleted" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#34D399" stopOpacity={0.42} />
                  <stop offset="95%" stopColor="#34D399" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(132, 153, 235, 0.12)" />
              <XAxis dataKey="label" stroke="#8D9BB5" fontSize={12} tickLine={false} />
              <YAxis stroke="#8D9BB5" fontSize={12} tickLine={false} allowDecimals={false} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend />
              <Area type="monotone" dataKey="created" name="Created" stroke="#8499EB" strokeWidth={2} fill="url(#analyticsCreated)" />
              <Area type="monotone" dataKey="completed" name="Completed" stroke="#34D399" strokeWidth={2.5} fill="url(#analyticsCompleted)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Category & Priority Breakdown */}
      <div className="dashboard-grid">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Category-Wise Distribution</h2>
              <p className="card-subtitle">Completed vs remaining tasks per category</p>
            </div>
          </div>

          {categoryDistribution.length === 0 ? (
            <div style={{ padding: 30, textAlign: 'center', color: 'var(--muted-text)' }}>
              Add tasks to visualize category distribution.
            </div>
          ) : (
            <div style={{ width: '100%', height: 280 }}>
              <ResponsiveContainer>
                <BarChart data={categoryDistribution} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(132, 153, 235, 0.12)" />
                  <XAxis dataKey="name" stroke="#8D9BB5" fontSize={11.5} tickLine={false} />
                  <YAxis stroke="#8D9BB5" fontSize={11.5} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend />
                  <Bar dataKey="completed" name="Completed" stackId="a" fill="#34D399" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="pending" name="Open" stackId="a" fill="#1562BC" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Priority-Wise Distribution</h2>
              <p className="card-subtitle">Share of tasks by urgency level</p>
            </div>
          </div>

          {summary.totalCreated === 0 ? (
            <div style={{ padding: 30, textAlign: 'center', color: 'var(--muted-text)' }}>
              No task priority data yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ width: '100%', height: 210 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie
                      data={priorityDistribution.filter((p) => p.total > 0)}
                      dataKey="total"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={4}
                    >
                      {priorityDistribution
                        .filter((p) => p.total > 0)
                        .map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                {priorityDistribution.map((p) => (
                  <div
                    key={p.name}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: 'rgba(20, 28, 48, 0.72)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5 }}>
                      <span style={{ width: 9, height: 9, borderRadius: '50%', background: p.color }} />
                      {p.name}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 13 }}>
                      {p.total}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
