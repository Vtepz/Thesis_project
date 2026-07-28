import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, Bell, Building2, CalendarDays, CheckCircle2, ChevronRight, ClipboardList,
  Clock3, FileBarChart, HeartPulse, LayoutDashboard, LogOut, Menu, Plus, Search,
  ShieldCheck, Stethoscope, Trash2, UserCog, UserRound, Users, X, Eye, Mail, MapPin, Phone,
  ChevronLeft, ChevronRight as CalendarNext, QrCode, RefreshCw,
} from "lucide-react";
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { QRCodeSVG } from "qrcode.react";
import { useAuth } from "./context/AuthContext";
import api from "./services/api";

const titleCase = (value = "") => value.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
const shortDate = (value) => value ? new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "—";
const shortTime = (value) => value ? new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—";
const errorText = (error) => error.response?.data?.message || "Something went wrong";
const localDateValue = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;

function Toast({ toast, clear }) {
  useEffect(() => { if (toast) { const id = setTimeout(clear, 3500); return () => clearTimeout(id); } }, [toast, clear]);
  return toast ? <div className={`toast ${toast.type || "success"}`}>{toast.message}</div> : null;
}

function StatusBadge({ value }) {
  return <span className={`badge ${value || "inactive"}`}>{titleCase(value || "unknown")}</span>;
}

function Spinner() {
  return <div className="spinner-wrap"><div className="spinner" /></div>;
}

function Modal({ title, children, close }) {
  return <div className="modal-backdrop" onMouseDown={close}>
    <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
      <div className="modal-head"><div><span className="eyebrow">MedShift form</span><h2>{title}</h2></div><button className="icon-btn" onClick={close}><X size={18} /></button></div>
      {children}
    </div>
  </div>;
}

function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "admin@hospital.com", password: "admin123" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const pendingQr = localStorage.getItem("pending_qr_token");
  if (user) return <Navigate to={pendingQr ? `/qr-attendance?token=${pendingQr}` : `/${user.role}/dashboard`} replace />;
  const submit = async (event) => {
    event.preventDefault(); setError(""); setLoading(true);
    try { const loggedIn = await login(form.email, form.password); const pending=localStorage.getItem("pending_qr_token"); navigate(pending?`/qr-attendance?token=${pending}`:`/${loggedIn.role}/dashboard`); }
    catch (err) { setError(errorText(err)); } finally { setLoading(false); }
  };
  return <div className="login-page">
    <section className="login-brand">
      <div className="brand-mark"><HeartPulse size={30} /></div>
      <div><strong>MedShift</strong><span>Hospital workforce intelligence</span></div>
      <div className="login-copy"><span className="eyebrow light">Professional care starts with a prepared team</span><h1>Every shift, clearly coordinated.</h1><p>A reliable attendance and scheduling workspace built for hospital administrators and doctors.</p></div>
      <div className="login-feature"><ShieldCheck /><div><strong>Secure role-based access</strong><span>Protected hospital operations and personal records</span></div></div>
    </section>
    <main className="login-form-wrap">
      <form className="login-card" onSubmit={submit}>
        <span className="eyebrow">Welcome back</span><h2>Sign in to MedShift</h2><p>Use your hospital account to continue.</p>
        {error && <div className="alert">{error}</div>}
        <label>Email address<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label>
        <label>Password<input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></label>
        <button className="btn primary wide" disabled={loading}>{loading ? "Signing in..." : "Sign in"} <ChevronRight size={17} /></button>
        <div className="demo-accounts"><strong>Demo access</strong><button type="button" onClick={() => setForm({ email: "admin@hospital.com", password: "admin123" })}>Admin account</button><button type="button" onClick={() => setForm({ email: "doctor@hospital.com", password: "doctor123" })}>Doctor account</button></div>
      </form>
    </main>
  </div>;
}

const adminMenu = [
  ["dashboard", LayoutDashboard], ["doctors", Stethoscope], ["departments", Building2],
  ["shift-types", Clock3], ["schedules", CalendarDays], ["attendance", Activity],
  ["qr-attendance", QrCode],
  ["leave-requests", ClipboardList], ["reports", FileBarChart], ["users", Users],
  ["notifications", Bell], ["operations", ShieldCheck], ["profile", UserCog],
];
const doctorMenu = [
  ["dashboard", LayoutDashboard], ["schedules", CalendarDays], ["attendance", Activity],
  ["leave-requests", ClipboardList], ["notifications", Bell], ["profile", UserRound],
];

function AppLayout({ children }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const menu = user.role === "admin" ? adminMenu : doctorMenu;
  const current = titleCase(location.pathname.split("/").at(-1));
  return <div className="app-shell">
    <aside className={open ? "sidebar open" : "sidebar"}>
      <div className="sidebar-brand"><div className="brand-mark small"><HeartPulse /></div><div><strong>MedShift</strong><span>Hospital System</span></div><button className="mobile-close" onClick={() => setOpen(false)}><X /></button></div>
      <nav><span className="nav-label">Workspace</span>{menu.map(([name, Icon]) => <NavLink key={name} to={`/${user.role}/${name}`} onClick={() => setOpen(false)}><Icon size={19} /><span>{titleCase(name)}</span></NavLink>)}</nav>
      <div className="sidebar-user"><div className="avatar">{user.full_name?.[0]}</div><div><strong>{user.full_name}</strong><span>{titleCase(user.role)}</span></div><button onClick={logout} title="Logout"><LogOut size={17} /></button></div>
    </aside>
    <div className="app-main">
      <header className="topbar"><button className="menu-btn" onClick={() => setOpen(true)}><Menu /></button><div><span className="eyebrow">Hospital operations</span><h1>{current}</h1></div><div className="topbar-right"><span>{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</span><NavLink className="icon-btn" to={`/${user.role}/notifications`}><Bell size={19} /></NavLink></div></header>
      <main className="content">{children}</main>
    </div>
  </div>;
}

function Protected({ role, children }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) return <Navigate to={`/${user.role}/dashboard`} replace />;
  return <AppLayout>{children}</AppLayout>;
}

function PageHead({ eyebrow = "Hospital workspace", title, description, action }) {
  return <div className="page-head"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2><p>{description}</p></div>{action}</div>;
}

function Metric({ icon: Icon, label, value, tone = "blue", note }) {
  return <article className="metric"><div className={`metric-icon ${tone}`}><Icon size={20} /></div><div><span>{label}</span><strong>{value ?? 0}</strong>{note && <small>{note}</small>}</div></article>;
}

function AdminDashboard() {
  const [data, setData] = useState({});
  const [chart, setChart] = useState([]);
  useEffect(() => { Promise.all([api.get("/reports/dashboard"), api.get("/reports/attendance-summary")]).then(([a, b]) => { setData(a.data); setChart(b.data); }); }, []);
  return <><PageHead title="Admin dashboard" description="A live overview of hospital staffing and attendance." />
    <div className="metrics-grid"><Metric icon={Stethoscope} label="Total doctors" value={data.total_doctors} /><Metric icon={Building2} label="Departments" value={data.total_departments} tone="teal" /><Metric icon={CheckCircle2} label="Today's attendance" value={data.today_attendance} tone="green" /><Metric icon={Clock3} label="Late doctors" value={data.late_doctors} tone="orange" /><Metric icon={ClipboardList} label="Pending leave" value={data.pending_leaves} tone="yellow" /><Metric icon={CalendarDays} label="Today's shifts" value={data.today_shifts} tone="purple" /></div>
    <div className="dashboard-grid"><section className="panel chart-panel"><div className="panel-title"><div><h3>Six-month attendance</h3><p>Completed and late records by month</p></div><StatusBadge value="live" /></div><ResponsiveContainer width="100%" height={300}><BarChart data={chart}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="completed" fill="#137a85" radius={[5,5,0,0]} /><Bar dataKey="late" fill="#f59e0b" radius={[5,5,0,0]} /></BarChart></ResponsiveContainer></section>
      <section className="panel focus-panel"><span className="eyebrow light">Today's focus</span><h3>{data.today_shifts || 0} clinical shifts scheduled</h3><p>Review unfilled attendance records and respond to {data.pending_leaves || 0} pending leave requests.</p><NavLink className="btn light" to="/admin/schedules">Open schedules <ChevronRight size={16} /></NavLink></section></div></>;
}

function DoctorDashboard() {
  const [stats, setStats] = useState({});
  const [schedules, setSchedules] = useState([]);
  useEffect(() => { Promise.all([api.get("/reports/dashboard"), api.get("/shift-schedules/my")]).then(([a,b]) => { setStats(a.data); setSchedules(b.data.slice(0,5)); }); }, []);
  return <><PageHead title="Doctor dashboard" description="Your shifts, attendance, and requests in one calm view." />
    <div className="metrics-grid three"><Metric icon={CheckCircle2} label="Attendance this month" value={stats.month_attendance} tone="green" /><Metric icon={Clock3} label="Late count" value={stats.late_count} tone="orange" /><Metric icon={ClipboardList} label="Pending leave" value={stats.pending_leaves} tone="yellow" /></div>
    <section className="panel"><div className="panel-title"><div><h3>Upcoming and recent shifts</h3><p>Your latest schedule assignments</p></div><NavLink className="text-link" to="/doctor/schedules">View all</NavLink></div><SimpleTable rows={schedules} columns={[["schedule_date","Date","date"],["shift_name","Shift"],["start_time","Starts"],["end_time","Ends"],["display_status","Status","status"]]} /></section></>;
}

const configs = {
  doctors: {
    title: "Doctor management", description: "Create each doctor's clinical profile and login account together.", endpoint: "/doctors", search: true, dependency: "departments",
    columns: [["doctor_code","Code"],["full_name","Doctor"],["department_name","Department"],["specialization","Specialization"],["phone","Phone"],["status","Account","status"]],
    fields: [["full_name","Full name","text",true],["email","Login email","email",true],["password","Initial login password","password"],["doctor_code","Doctor code","text",true],["department_id","Department","departments",true],["specialization","Specialization"],["phone","Phone"],["gender","Gender","select:Male|Female|Other"],["address","Address","textarea"],["date_of_birth","Date of birth","date"]],
  },
  departments: {
    title: "Departments", description: "Organize doctors by their clinical department.", endpoint: "/departments",
    columns: [["department_name","Department"],["description","Description"],["doctor_count","Doctors"]],
    fields: [["department_name","Department name","text",true],["description","Description","textarea"]],
  },
  "shift-types": {
    title: "Shift types", description: "Define reusable hospital coverage windows.", endpoint: "/shift-types",
    columns: [["shift_name","Shift"],["start_time","Start"],["end_time","End"],["description","Description"]],
    fields: [["shift_name","Shift name","text",true],["start_time","Start time","time",true],["end_time","End time","time",true],["description","Description","textarea"]],
  },
  schedules: {
    title: "Shift schedules", description: "Assign and manage doctor coverage.", endpoint: "/shift-schedules", dependency: "schedule",
    columns: [["schedule_date","Date","date"],["doctor_name","Doctor"],["department_name","Department"],["shift_name","Shift"],["start_time","Starts"],["display_status","Status","status"]],
    fields: [["doctor_id","Doctor","doctors",true],["shift_type_id","Shift type","shift-types",true],["schedule_date","Schedule date","date",true],["status","Status","select:scheduled|completed|cancelled"]],
  },
  users: {
    title: "User accounts", description: "Control login access and add administrators. Create doctors from Doctor management.", endpoint: "/users", search: true,
    columns: [["full_name","Name"],["email","Email"],["role","Role","status"],["status","Status","status"],["created_at","Created","date"]],
    fields: [["full_name","Full name","text",true],["email","Email","email",true],["password","New password","password"],["role","Role","select:admin|doctor"],["status","Status","select:active|inactive"]],
  },
};

function SimpleTable({ rows, columns, actions, empty = "No records found." }) {
  return <div className="table-wrap"><table><thead><tr>{columns.map(([,label]) => <th key={label}>{label}</th>)}{actions && <th>Actions</th>}</tr></thead><tbody>{rows.length ? rows.map((row) => <tr key={row.id || JSON.stringify(row)}>{columns.map(([key,,type]) => <td key={key}>{type === "status" ? <StatusBadge value={row[key]} /> : type === "date" ? shortDate(row[key]) : type === "time" ? shortTime(row[key]) : type === "datetime" ? `${shortDate(row[key])} ${shortTime(row[key])}` : row[key] ?? "—"}</td>)}{actions && <td><div className="table-actions">{actions(row)}</div></td>}</tr>) : <tr><td colSpan={columns.length + (actions ? 1 : 0)}><div className="empty"><ClipboardList /><strong>{empty}</strong><span>Try changing the filters or add a new record.</span></div></td></tr>}</tbody></table></div>;
}

function ResourcePage({ type }) {
  const config = configs[type];
  const [rows, setRows] = useState([]), [deps, setDeps] = useState({}), [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState(null), [form, setForm] = useState({}), [loading, setLoading] = useState(true), [toast, setToast] = useState(null);
  const [modalError, setModalError] = useState("");
  const [doctorView, setDoctorView] = useState(null), [viewLoading, setViewLoading] = useState(false);
  const load = async () => { setLoading(true); try { const { data } = await api.get(config.endpoint, { params: { search } }); setRows(data); } catch (e) { setToast({ type: "error", message: errorText(e) }); } finally { setLoading(false); } };
  useEffect(() => { load(); }, [type]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const endpoints = config.dependency === "schedule" ? ["/doctors","/shift-types"] : config.dependency === "departments" ? ["/departments"] : [];
    Promise.all(endpoints.map((url) => api.get(url))).then((results) => setDeps(Object.fromEntries(endpoints.map((url,i) => [url.slice(1), results[i].data]))));
  }, [type]); // eslint-disable-line react-hooks/exhaustive-deps
  const visibleRows = useMemo(() => {
    const term = search.toLowerCase();
    return term ? rows.filter((row) => JSON.stringify(row).toLowerCase().includes(term)) : rows;
  }, [rows, search]);
  const pageCount = Math.max(1, Math.ceil(visibleRows.length / 8));
  const pagedRows = visibleRows.slice((page - 1) * 8, page * 8);
  const open = (row = {}) => {
    setModalError("");
    const usedCodes = new Set(rows.map((item) => String(item.doctor_code || "").toUpperCase()));
    let nextCode = rows.length + 1;
    while (usedCodes.has(`DOC-${String(nextCode).padStart(3, "0")}`)) nextCode += 1;
    const defaults = type === "doctors" ? { doctor_code:`DOC-${String(nextCode).padStart(3, "0")}` } : type === "users" ? { role:"admin", status:"active" } : {};
    setForm({ ...defaults, ...row, schedule_date: row.schedule_date?.slice(0,10), date_of_birth: row.date_of_birth?.slice(0,10) });
    setModal(row.id ? "Edit" : "Add");
  };
  const save = async (event) => { event.preventDefault(); setModalError(""); try { if (form.id) await api.put(`${config.endpoint}/${form.id}`, form); else await api.post(config.endpoint, form); setModal(null); setToast({ message: type === "doctors" ? "Doctor profile and login account saved" : `${type === "shift-types" ? "Shift type" : titleCase(type)} saved` }); load(); } catch(e) { const message=errorText(e);setModalError(message);setToast({ type:"error", message }); } };
  const remove = async (row) => { if (!confirm(`Delete ${row.full_name || row.department_name || row.shift_name || "this record"}?`)) return; try { await api.delete(`${config.endpoint}/${row.id}`); setToast({message:"Record deleted"}); load(); } catch(e){setToast({type:"error",message:errorText(e)});} };
  const cancelSchedule = async (row) => { try { await api.put(`${config.endpoint}/${row.id}`, { status:"cancelled" }); setRows(current=>current.map(item=>item.id===row.id?{...item,status:"cancelled",display_status:"cancelled"}:item)); setToast({message:"Shift cancelled and removed from calendar"}); await load(); return true; } catch(e){setToast({type:"error",message:errorText(e)});return false;} };
  const viewDoctor = async (row) => {
    setViewLoading(true);
    try { const { data } = await api.get(`/doctors/${row.id}`); setDoctorView(data); }
    catch (e) { setToast({ type:"error", message:errorText(e) }); }
    finally { setViewLoading(false); }
  };
  return <><PageHead title={config.title} description={config.description} action={<button className="btn primary" onClick={() => open()}><Plus size={17} /> Add new</button>} />
    {type==="schedules"&&<AdminScheduleCalendar rows={rows} edit={open} cancel={cancelSchedule}/>}
    <section className="panel"><div className="toolbar"><div className="search"><Search size={17}/><input placeholder={`Search or filter ${type}...`} value={search} onChange={(e)=>{setSearch(e.target.value);setPage(1);}} /></div><span className="record-count">{visibleRows.length} records</span></div>
      {loading ? <Spinner/> : <><SimpleTable rows={pagedRows} columns={config.columns} actions={(row) => <>{type==="doctors" && <button className="table-btn view" disabled={viewLoading} onClick={()=>viewDoctor(row)}><Eye size={13}/> View</button>}<button className="table-btn" onClick={()=>open(row)}>Edit</button>{type==="schedules" && row.status!=="cancelled" && <button className="table-btn warning" onClick={()=>cancelSchedule(row)}>Cancel</button>}<button className="icon-btn danger" onClick={()=>remove(row)}><Trash2 size={15}/></button></>} /><div className="pagination"><button disabled={page===1} onClick={()=>setPage(page-1)}>Previous</button><span>Page {page} of {pageCount}</span><button disabled={page===pageCount} onClick={()=>setPage(page+1)}>Next</button></div></>}</section>
    {modal && <Modal title={`${modal} ${config.title.toLowerCase()}`} close={()=>setModal(null)}><form onSubmit={save}>{modalError&&<div className="form-error"><strong>Unable to save</strong><span>{modalError}</span></div>}<div className="form-grid">{config.fields.map(([name,label,inputType="text",required]) => <Field key={name} name={name} label={label} type={inputType} required={required} value={form[name] ?? ""} set={(value)=>setForm({...form,[name]:value})} deps={deps}/>)}</div><div className="modal-actions"><button type="button" className="btn ghost" onClick={()=>setModal(null)}>Cancel</button><button className="btn primary">Save record</button></div></form></Modal>}
    {doctorView && <DoctorDetails doctor={doctorView} close={()=>setDoctorView(null)} edit={()=>{setDoctorView(null);open(doctorView);}} />}
    <Toast toast={toast} clear={()=>setToast(null)} /></>;
}

function AdminScheduleCalendar({ rows, edit, cancel }) {
  const [month,setMonth]=useState(()=>new Date()),[selected,setSelected]=useState(null);
  const key=(date)=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
  const activeRows=useMemo(()=>rows.filter(row=>row.status!=="cancelled"),[rows]);
  const grouped=useMemo(()=>activeRows.reduce((map,row)=>{const date=String(row.schedule_date).slice(0,10);(map[date]||=[]).push(row);return map;},{}),[activeRows]);
  const y=month.getFullYear(),m=month.getMonth(),first=new Date(y,m,1),start=new Date(y,m,1-first.getDay());
  const days=Array.from({length:42},(_,i)=>{const date=new Date(start);date.setDate(start.getDate()+i);return date;}),todayKey=key(new Date());
  const cancelFromPopup=async(shift)=>{if(await cancel(shift))setSelected(null);};
  return <><section className="panel calendar-panel admin-calendar"><div className="calendar-toolbar"><button className="icon-btn" onClick={()=>setMonth(new Date(y,m-1,1))}><ChevronLeft size={18}/></button><div><span className="eyebrow">Hospital coverage</span><h3>{month.toLocaleDateString(undefined,{month:"long",year:"numeric"})}</h3></div><button className="icon-btn" onClick={()=>setMonth(new Date(y,m+1,1))}><CalendarNext size={18}/></button></div><div className="calendar-weekdays">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d=><span key={d}>{d}</span>)}</div><div className="calendar-grid">{days.map(day=>{const dateKey=key(day),shifts=grouped[dateKey]||[],isToday=dateKey===todayKey;return <button key={dateKey} type="button" onClick={()=>shifts.length&&setSelected({date:day,shifts})} className={`calendar-day ${day.getMonth()!==m?"outside":""} ${isToday?"today":""} ${shifts.length?"has-shift":""}`}><span className="day-number">{day.getDate()}</span>{isToday&&<span className="today-label">Today</span>}<div className="day-shifts">{shifts.slice(0,3).map(shift=><span key={shift.id} data-schedule-id={shift.id} className={`calendar-shift ${shift.display_status}`} title={`${shift.doctor_name} · ${shift.shift_name}`}><strong>{shift.doctor_name}</strong><small>{shift.shift_name}</small></span>)}{shifts.length>3&&<small className="more-shifts">+{shifts.length-3} more</small>}</div></button>})}</div></section>{selected&&<Modal title={selected.date.toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric",year:"numeric"})} close={()=>setSelected(null)}><div className="selected-shifts">{selected.shifts.map(shift=><article key={shift.id} data-schedule-id={shift.id} className="selected-shift admin-shift-detail"><div className="metric-icon teal"><Clock3 size={19}/></div><div><h3>{shift.doctor_name}</h3><p>{shift.shift_name} · {String(shift.start_time).slice(0,5)} - {String(shift.end_time).slice(0,5)}</p></div><StatusBadge value={shift.display_status}/><div className="table-actions"><button className="table-btn" onClick={()=>{setSelected(null);edit(shift);}}>Edit</button><button className="table-btn warning" onClick={()=>cancelFromPopup(shift)}>Cancel</button></div></article>)}</div></Modal>}</>;
}

function DoctorDetails({ doctor, close, edit }) {
  const completed = doctor.attendance?.filter((item) => item.work_status === "completed" || item.status === "completed").length || 0;
  const late = doctor.attendance?.filter((item) => item.punctuality_status === "late" || item.status === "late").length || 0;
  return <Modal title="Doctor details" close={close}>
    <div className="doctor-summary">
      <div className="avatar doctor-avatar">{doctor.full_name?.split(" ").map((part)=>part[0]).slice(-2).join("")}</div>
      <div><span className="eyebrow">{doctor.doctor_code}</span><h2>{doctor.full_name}</h2><p>{doctor.specialization || "No specialization"} · {doctor.department_name || "No department"}</p><StatusBadge value={doctor.status}/></div>
      <button className="btn secondary doctor-edit" onClick={edit}>Edit profile</button>
    </div>
    <div className="doctor-contact">
      <div><Mail size={16}/><span><small>Email</small>{doctor.email}</span></div>
      <div><Phone size={16}/><span><small>Phone</small>{doctor.phone || "Not provided"}</span></div>
      <div><MapPin size={16}/><span><small>Address</small>{doctor.address || "Not provided"}</span></div>
    </div>
    <div className="detail-metrics"><Metric icon={CalendarDays} label="Recent shifts" value={doctor.schedules?.length || 0}/><Metric icon={CheckCircle2} label="Completed" value={completed} tone="green"/><Metric icon={Clock3} label="Late records" value={late} tone="orange"/></div>
    <div className="details-section"><div className="panel-title"><div><h3>Assigned shifts</h3><p>Latest schedule assignments</p></div></div><SimpleTable rows={doctor.schedules || []} columns={[["schedule_date","Date","date"],["shift_name","Shift"],["start_time","Start"],["end_time","End"],["status","Status","status"]]} empty="No shifts assigned."/></div>
    <div className="details-section"><div className="panel-title"><div><h3>Recent attendance</h3><p>Latest check-in and check-out records</p></div></div><SimpleTable rows={doctor.attendance || []} columns={[["attendance_date","Date","date"],["shift_name","Shift"],["punctuality_status","Punctuality","status"],["work_status","Work","status"]]} empty="No attendance records."/></div>
  </Modal>;
}

function Field({ name, label, type = "text", required, value, set, deps = {} }) {
  if (type === "textarea") return <label className="field full">{label}<textarea value={value} onChange={(e)=>set(e.target.value)} required={required}/></label>;
  const selectValues = type.startsWith("select:") ? type.split(":")[1].split("|") : null;
  const dependency = deps[type];
  if (selectValues || dependency) return <label className="field">{label}<select value={value} onChange={(e)=>set(e.target.value)} required={required}><option value="">Select {label.toLowerCase()}</option>{selectValues?.map((item)=><option key={item} value={item}>{titleCase(item)}</option>)}{dependency?.map((item)=><option key={item.id} value={item.id}>{item.full_name || item.department_name || item.shift_name}</option>)}</select></label>;
  return <label className="field">{label}<input name={name} type={type} value={value} onChange={(e)=>set(e.target.value)} required={required}/></label>;
}

function AttendancePage({ doctor = false }) {
  const [rows,setRows]=useState([]),[toast,setToast]=useState(null),[busy,setBusy]=useState(false),[filters,setFilters]=useState({date:"",status:""});
  const load=()=>api.get(doctor?"/attendance/my":"/attendance",{params:filters}).then(({data})=>setRows(data)).catch(e=>setToast({type:"error",message:errorText(e)}));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const punch=async(action)=>{setBusy(true);try{await api.post(`/attendance/${action}`);setToast({message:action==="check-in"?"Checked in successfully":"Checked out successfully"});load();}catch(e){setToast({type:"error",message:errorText(e)});}finally{setBusy(false);}};
  const exportCsv=async()=>{const {data}=await api.get("/attendance/report");const keys=Object.keys(data[0]||{});const csv=[keys.join(","),...data.map(r=>keys.map(k=>`"${r[k]??""}"`).join(","))].join("\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download="attendance-report.csv";a.click();};
  return <><PageHead title={doctor?"My attendance":"Attendance management"} description={doctor?"Check in, check out, and review your attendance history.":"Monitor hospital-wide attendance records and export reports."} action={doctor?<div className="button-row"><button disabled={busy} className="btn primary" onClick={()=>punch("check-in")}>Check in</button><button disabled={busy} className="btn secondary" onClick={()=>punch("check-out")}>Check out</button></div>:<button className="btn secondary" onClick={exportCsv}>Export CSV</button>}/>
    {doctor&&<section className="attendance-flow"><div><span>1</span><strong>Have today's shift</strong><small>An admin must assign your shift first.</small></div><ChevronRight/><div><span>2</span><strong>Check in once</strong><small>The system records present or late.</small></div><ChevronRight/><div><span>3</span><strong>Check out after work</strong><small>Your attendance becomes completed.</small></div></section>}
    <section className="panel">{!doctor&&<div className="filter-row"><input type="date" value={filters.date} onChange={e=>setFilters({...filters,date:e.target.value})}/><select value={filters.status} onChange={e=>setFilters({...filters,status:e.target.value})}><option value="">All statuses</option><option value="present">Present</option><option value="late">Late</option><option value="absent">Absent</option></select><button className="btn secondary" onClick={load}>Apply filters</button></div>}<SimpleTable rows={rows} columns={doctor?[["attendance_date","Date","date"],["shift_name","Shift"],["check_in_time","Check in","time"],["punctuality_status","Punctuality","status"],["work_status","Work status","status"]]:[["attendance_date","Date","date"],["doctor_name","Doctor"],["department_name","Department"],["shift_name","Shift"],["punctuality_status","Punctuality","status"],["minutes_late","Minutes late"],["work_status","Work","status"]]} /></section><Toast toast={toast} clear={()=>setToast(null)}/></>;
}

function LeavePage({ doctor=false }) {
  const [rows,setRows]=useState([]),[modal,setModal]=useState(false),[form,setForm]=useState({leave_type:"Annual Leave"}),[toast,setToast]=useState(null);
  const load=()=>api.get(doctor?"/leave-requests/my":"/leave-requests").then(({data})=>setRows(data));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const submit=async(e)=>{e.preventDefault();try{await api.post("/leave-requests",form);setModal(false);setToast({message:"Leave request submitted"});load();}catch(err){setToast({type:"error",message:errorText(err)});}};
  const decide=async(row,status)=>{const comment=prompt(`Optional comment for ${status}:`)??"";try{await api.put(`/leave-requests/${row.id}/${status}`,{admin_comment:comment});setToast({message:`Request ${status}`});load();}catch(err){setToast({type:"error",message:errorText(err)});}};
  const columns=doctor?[["leave_type","Type"],["start_date","From","date"],["end_date","To","date"],["reason","Reason"],["status","Status","status"],["admin_comment","Admin comment"]]:[["doctor_name","Doctor"],["department_name","Department"],["leave_type","Type"],["start_date","From","date"],["end_date","To","date"],["reason","Reason"],["status","Status","status"]];
  return <><PageHead title={doctor?"Leave requests":"Leave request management"} description={doctor?"Request time away and follow each decision.":"Review and decide doctor leave requests."} action={doctor?<button className="btn primary" onClick={()=>setModal(true)}><Plus size={17}/>New request</button>:null}/><section className="panel"><SimpleTable rows={rows} columns={columns} actions={!doctor?(row)=>row.status==="pending"?<><button className="table-btn approve" onClick={()=>decide(row,"approve")}>Approve</button><button className="table-btn danger-text" onClick={()=>decide(row,"reject")}>Reject</button></>:<span>Decided</span>:null}/></section>{modal&&<Modal title="Submit leave request" close={()=>setModal(false)}><form onSubmit={submit}><div className="form-grid"><Field label="Leave type" type="select:Annual Leave|Sick Leave|Emergency Leave|Study Leave" value={form.leave_type} set={v=>setForm({...form,leave_type:v})} required/><Field label="Start date" type="date" value={form.start_date||""} set={v=>setForm({...form,start_date:v})} required/><Field label="End date" type="date" value={form.end_date||""} set={v=>setForm({...form,end_date:v})} required/><Field label="Reason" type="textarea" value={form.reason||""} set={v=>setForm({...form,reason:v})} required/></div><div className="modal-actions"><button className="btn ghost" type="button" onClick={()=>setModal(false)}>Cancel</button><button className="btn primary">Submit request</button></div></form></Modal>}<Toast toast={toast} clear={()=>setToast(null)}/></>;
}

function ScheduleDoctor() {
  const [rows,setRows]=useState([]),[month,setMonth]=useState(()=>new Date()),[selected,setSelected]=useState(null),[loading,setLoading]=useState(true);
  useEffect(()=>{api.get("/shift-schedules/my").then(({data})=>setRows(data)).finally(()=>setLoading(false));},[]);
  const dateKey = (date) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
  const shiftMap = useMemo(() => rows.reduce((map,row)=>{const key=String(row.schedule_date).slice(0,10);(map[key] ||= []).push(row);return map;},{}),[rows]);
  const year=month.getFullYear(),monthIndex=month.getMonth(),firstDay=new Date(year,monthIndex,1),start=new Date(year,monthIndex,1-firstDay.getDay());
  const days=Array.from({length:42},(_,index)=>{const day=new Date(start);day.setDate(start.getDate()+index);return day;});
  const move=(amount)=>setMonth(new Date(year,monthIndex+amount,1));
  const todayKey=dateKey(new Date());
  return <><PageHead title="My shift calendar" description="See every assigned shift in a clear monthly calendar." action={<button className="btn secondary" onClick={()=>setMonth(new Date())}>Today</button>}/>
    <section className="panel calendar-panel">
      <div className="calendar-toolbar"><button className="icon-btn" onClick={()=>move(-1)} aria-label="Previous month"><ChevronLeft size={18}/></button><div><span className="eyebrow">Schedule month</span><h3>{month.toLocaleDateString(undefined,{month:"long",year:"numeric"})}</h3></div><button className="icon-btn" onClick={()=>move(1)} aria-label="Next month"><CalendarNext size={18}/></button></div>
      {loading?<Spinner/>:<><div className="calendar-weekdays">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(day=><span key={day}>{day}</span>)}</div><div className="calendar-grid">{days.map(day=>{const key=dateKey(day),shifts=shiftMap[key]||[],outside=day.getMonth()!==monthIndex,isToday=key===todayKey;return <button key={key} className={`calendar-day ${outside?"outside":""} ${isToday?"today":""} ${shifts.length?"has-shift":""}`} onClick={()=>shifts.length&&setSelected({date:day,shifts})}><span className="day-number">{day.getDate()}</span>{isToday&&<span className="today-label">Today</span>}<div className="day-shifts">{shifts.slice(0,2).map(shift=><span key={shift.id} className={`calendar-shift ${shift.display_status||shift.status}`}><strong>{shift.shift_name}</strong><small>{String(shift.start_time).slice(0,5)}</small></span>)}{shifts.length>2&&<small className="more-shifts">+{shifts.length-2} more</small>}</div></button>})}</div></>}
      <div className="calendar-legend"><span><i className="scheduled"/>Scheduled</span><span><i className="completed"/>Completed</span><span><i className="cancelled"/>Cancelled</span><span><i className="absent"/>Absent</span></div>
    </section>
    <section className="panel schedule-list"><div className="panel-title"><div><h3>All assigned shifts</h3><p>Detailed schedule list</p></div></div><SimpleTable rows={rows} columns={[["schedule_date","Date","date"],["shift_name","Shift"],["start_time","Start"],["end_time","End"],["display_status","Status","status"]]}/></section>
    {selected&&<Modal title={selected.date.toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric",year:"numeric"})} close={()=>setSelected(null)}><div className="selected-shifts">{selected.shifts.map(shift=><article key={shift.id} className="selected-shift"><div className={`metric-icon ${shift.display_status==="completed"?"purple":"teal"}`}><Clock3 size={19}/></div><div><h3>{shift.shift_name}</h3><p>{String(shift.start_time).slice(0,5)} – {String(shift.end_time).slice(0,5)}</p></div><StatusBadge value={shift.display_status||shift.status}/></article>)}</div></Modal>}
  </>;
}

function Notifications() {
  const [rows,setRows]=useState([]); const load=()=>api.get("/notifications").then(({data})=>setRows(data)); useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const read=async(row)=>{await api.put(`/notifications/${row.id}/read`);load();};
  const readAll=async()=>{await api.put("/notifications/read-all");load();};
  return <><PageHead title="Notifications" description="Updates about schedules, leave decisions, reminders, and warnings." action={rows.some(row=>!row.is_read)?<button className="btn secondary" onClick={readAll}>Mark all read</button>:null}/><div className="notification-list">{rows.length?rows.map(row=><button key={row.id} className={`notification ${row.is_read?"read":""}`} onClick={()=>read(row)}><div className={`metric-icon ${row.notification_type==="warning"?"orange":"teal"}`}><Bell size={18}/></div><div><strong>{row.title}</strong><p>{row.message}</p><span>{titleCase(row.notification_type)} · {shortDate(row.created_at)}</span></div>{!row.is_read&&<i/>}</button>):<div className="panel empty"><Bell/><strong>All caught up</strong></div>}</div></>;
}

function Operations() {
  const [settings,setSettings]=useState(null),[logs,setLogs]=useState([]),[search,setSearch]=useState(""),[toast,setToast]=useState(null);
  const [announcement,setAnnouncement]=useState({title:"",message:"",audience:"doctors"});
  const loadLogs=()=>api.get("/audit-logs",{params:{search}}).then(({data})=>setLogs(data));
  useEffect(()=>{api.get("/settings").then(({data})=>setSettings(data));loadLogs();},[]); // eslint-disable-line react-hooks/exhaustive-deps
  const save=async(e)=>{e.preventDefault();try{const {data}=await api.put("/settings",settings);setSettings(data);setToast({message:"Operational settings updated"});}catch(err){setToast({type:"error",message:errorText(err)});}};
  const sendAnnouncement=async(e)=>{e.preventDefault();try{const {data}=await api.post("/notifications/announce",announcement);setAnnouncement({title:"",message:"",audience:"doctors"});setToast({message:data.message});loadLogs();}catch(err){setToast({type:"error",message:errorText(err)});}};
  return <><PageHead title="Operations & audit" description="Configure attendance rules and review important system actions."/>
    <section className="panel"><div className="panel-title"><div><h3>Hospital attendance rules</h3><p>These settings apply to all doctors and schedules.</p></div></div>{settings?<form onSubmit={save}><div className="settings-grid"><Field label="Check-in grace period (minutes)" type="number" value={settings.grace_period_minutes} set={v=>setSettings({...settings,grace_period_minutes:Number(v)})}/><Field label="Minimum rest between shifts (hours)" type="number" value={settings.minimum_rest_hours} set={v=>setSettings({...settings,minimum_rest_hours:Number(v)})}/><Field label="Upcoming shift reminder (hours)" type="number" value={settings.reminder_hours} set={v=>setSettings({...settings,reminder_hours:Number(v)})}/></div><button className="btn primary">Save rules</button></form>:<Spinner/>}</section>
    <section className="panel"><div className="panel-title"><div><h3>Send announcement</h3><p>Deliver an important message directly to user notification inboxes.</p></div></div><form onSubmit={sendAnnouncement}><div className="announcement-grid"><Field label="Announcement title" value={announcement.title} set={v=>setAnnouncement({...announcement,title:v})} required/><Field label="Audience" type="select:doctors|admins|all" value={announcement.audience} set={v=>setAnnouncement({...announcement,audience:v})} required/><Field label="Message" type="textarea" value={announcement.message} set={v=>setAnnouncement({...announcement,message:v})} required/></div><button className="btn primary"><Bell size={16}/>Send announcement</button></form></section>
    <section className="panel"><div className="panel-title"><div><h3>Audit log</h3><p>Who changed schedules, attendance, leave, and settings.</p></div></div><div className="toolbar"><div className="search"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>e.key==="Enter"&&loadLogs()} placeholder="Search actions or people..."/></div><button className="btn secondary" onClick={loadLogs}>Search</button></div><SimpleTable rows={logs} columns={[["created_at","Time","datetime"],["actor_name","Actor"],["action","Action"],["entity_type","Entity"],["entity_id","ID"]]}/></section><Toast toast={toast} clear={()=>setToast(null)}/></>;
}

function QRAttendanceAdmin() {
  const [shiftTypes,setShiftTypes]=useState([]),[token,setToken]=useState(null),[logs,setLogs]=useState([]),[seconds,setSeconds]=useState(0),[toast,setToast]=useState(null);
  const [form,setForm]=useState({action_type:"check_in",shift_type_id:"",schedule_date:localDateValue(),expiry_minutes:5});
  const loadLogs=()=>api.get("/qr-attendance/logs",{params:{date:form.schedule_date}}).then(({data})=>setLogs(data));
  useEffect(()=>{Promise.all([api.get("/shift-types"),api.get("/qr-attendance/active"),api.get("/qr-attendance/logs",{params:{date:localDateValue()}})]).then(([types,active,scanLogs])=>{setShiftTypes(types.data);setForm(current=>({...current,shift_type_id:String(types.data[0]?.id||"")}));setToken(active.data[0]||null);setLogs(scanLogs.data);});},[]);
  useEffect(()=>{const update=()=>setSeconds(token?Math.max(0,Math.floor((new Date(token.expires_at)-new Date())/1000)):0);update();const id=setInterval(update,1000);return()=>clearInterval(id);},[token]);
  const generate=async(e)=>{e?.preventDefault();try{const {data}=await api.post("/qr-attendance/generate",form);setToken(data);setToast({message:"Shared QR attendance session generated"});loadLogs();}catch(err){setToast({type:"error",message:errorText(err)});}};
  const countdown=`${String(Math.floor(seconds/60)).padStart(2,"0")}:${String(seconds%60).padStart(2,"0")}`;
  return <><PageHead title="QR Attendance Management" description="Generate one shared QR session for all doctors assigned to a selected shift."/>
    <div className="qr-admin-grid"><section className="panel"><div className="panel-title"><div><h3>Generate QR session</h3><p>The QR contains only a secure, expiring random token.</p></div></div><form onSubmit={generate}><div className="form-grid"><Field label="Attendance action" type="select:check_in|check_out" value={form.action_type} set={v=>setForm({...form,action_type:v})} required/><Field label="Shift type" type="shift-types" value={form.shift_type_id} set={v=>setForm({...form,shift_type_id:v})} deps={{"shift-types":shiftTypes}} required/><Field label="Schedule date" type="date" value={form.schedule_date} set={v=>setForm({...form,schedule_date:v})} required/><Field label="Expiry minutes" type="number" value={form.expiry_minutes} set={v=>setForm({...form,expiry_minutes:Number(v)})} required/></div><button className="btn primary"><QrCode size={17}/>Generate QR code</button></form></section>
      <section className="panel qr-display"><div className="panel-title"><div><h3>Shared attendance QR</h3><p>Display this screen where assigned doctors can scan it.</p></div>{token&&<StatusBadge value={seconds>0?"active":"expired"}/>}</div>{token?<><div className={seconds>0?"qr-code-wrap":"qr-code-wrap expired"}><QRCodeSVG value={token.qr_url} size={230} level="H" marginSize={2}/></div><strong className="qr-countdown">{seconds>0?countdown:"Expired"}</strong><p className="qr-session-label">{titleCase(token.action_type)} · {token.shift_name} · {shortDate(token.schedule_date)}</p>{!token.qr_url?.startsWith("https://")&&<div className="form-error"><strong>Local network QR</strong><span>Doctors outside this Wi-Fi cannot open it. Open the admin dashboard through the public tunnel, then regenerate.</span></div>}<code className="qr-url">{token.qr_url}</code><button className="btn secondary" onClick={generate}><RefreshCw size={16}/>Regenerate QR</button></>:<div className="empty"><QrCode/><strong>No active QR session</strong><span>Complete the form to generate a shared attendance QR.</span></div>}</section></div>
    <section className="panel"><div className="panel-title"><div><h3>QR scan logs</h3><p>Successful and failed scans for the selected date.</p></div><button className="btn secondary" onClick={loadLogs}>Refresh logs</button></div><SimpleTable rows={logs} columns={[["doctor_name","Doctor"],["shift_name","Shift"],["action_type","Action","status"],["scan_time","Scan time","datetime"],["status","Result","status"],["message","Message"]]}/></section><Toast toast={toast} clear={()=>setToast(null)}/></>;
}

function QRAttendanceFlow() {
  const {user,loading}=useAuth(),location=useLocation(),navigate=useNavigate(),started=useRef(false);
  const token=new URLSearchParams(location.search).get("token");
  const [info,setInfo]=useState(null),[result,setResult]=useState(null),[error,setError]=useState("");
  useEffect(()=>{if(!token){setError("Invalid QR code: no token was provided.");return;}if(loading)return;if(!user){localStorage.setItem("pending_qr_token",token);navigate("/login",{replace:true});return;}if(user.role!=="doctor"){setError("Only a logged-in doctor can record QR attendance.");localStorage.removeItem("pending_qr_token");return;}if(started.current)return;started.current=true;(async()=>{try{const verified=await api.get(`/qr-attendance/verify/${token}`);setInfo(verified.data);const scanned=await api.post("/qr-attendance/scan",{token});setResult(scanned.data);}catch(err){setError(errorText(err));}finally{localStorage.removeItem("pending_qr_token");}})();},[token,user,loading,navigate]);
  const success=Boolean(result);
  return <div className="qr-result-page"><div className={`qr-result-card ${success?"success":error?"failure":""}`}><div className="brand-mark"><HeartPulse size={28}/></div>{!result&&!error?<><Spinner/><h2>Processing QR attendance</h2><p>{info?`${titleCase(info.action_type)} · ${info.shift_name}`:"Verifying secure QR session..."}</p></>:success?<><div className="result-icon success"><CheckCircle2 size={42}/></div><span className="eyebrow">Attendance recorded</span><h2>{result.message}</h2><div className="result-details"><p><span>Doctor</span><strong>{result.doctor_name}</strong></p><p><span>Shift</span><strong>{result.shift_name}</strong></p><p><span>Time</span><strong>{shortTime(result.event_time)}</strong></p><p><span>Punctuality</span><StatusBadge value={result.punctuality_status}/></p><p><span>Work status</span><StatusBadge value={result.work_status}/></p></div></>:<><div className="result-icon failure"><X size={42}/></div><span className="eyebrow">Attendance not recorded</span><h2>QR attendance failed</h2><p className="result-error">{error}</p></>}<button className="btn primary wide" onClick={()=>navigate(user?`/${user.role}/dashboard`:"/login")}>Return to dashboard</button></div></div>;
}

function Profile() {
  const {user,setUser}=useAuth(); const [form,setForm]=useState(user),[toast,setToast]=useState(null);
  useEffect(()=>{api.get("/auth/me").then(({data})=>setForm(data));},[]);
  const save=async(e)=>{e.preventDefault();try{await api.put("/auth/profile",form);const {data}=await api.get("/auth/me");setUser(data);localStorage.setItem("user",JSON.stringify(data));setToast({message:"Profile updated"});}catch(err){setToast({type:"error",message:errorText(err)});}};
  return <><PageHead title="My profile" description="Keep your personal and professional information current."/><section className="panel profile-panel"><div className="profile-hero"><div className="avatar large">{form.full_name?.[0]}</div><div><h3>{form.full_name}</h3><p>{form.email}</p><StatusBadge value={form.role}/></div></div><form onSubmit={save}><div className="form-grid"><Field label="Full name" value={form.full_name||""} set={v=>setForm({...form,full_name:v})}/>{form.role==="doctor"&&<><Field label="Phone" value={form.phone||""} set={v=>setForm({...form,phone:v})}/><Field label="Specialization" value={form.specialization||""} set={v=>setForm({...form,specialization:v})}/><Field label="Address" type="textarea" value={form.address||""} set={v=>setForm({...form,address:v})}/></>}</div><button className="btn primary">Save profile</button></form></section><Toast toast={toast} clear={()=>setToast(null)}/></>;
}

function Reports() {
  const [summary,setSummary]=useState([]),[doctors,setDoctors]=useState([]),[departments,setDepartments]=useState([]);
  useEffect(()=>{Promise.all([api.get("/reports/attendance-summary"),api.get("/reports/doctor-performance"),api.get("/reports/department-summary")]).then(([a,b,c])=>{setSummary(a.data);setDoctors(b.data);setDepartments(c.data);});},[]);
  return <><PageHead title="Reports & analytics" description="Performance trends across doctors, shifts, and departments."/><section className="panel chart-panel"><div className="panel-title"><div><h3>Monthly attendance trend</h3><p>Completed and late attendance records</p></div></div><ResponsiveContainer width="100%" height={300}><BarChart data={summary}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="label"/><YAxis/><Tooltip/><Bar dataKey="completed" fill="#137a85" radius={[5,5,0,0]}/><Bar dataKey="late" fill="#f59e0b" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></section><div className="report-grid"><section className="panel"><div className="panel-title"><h3>Doctor performance</h3></div><SimpleTable rows={doctors} columns={[["doctor_name","Doctor"],["department_name","Department"],["total","Records"],["late","Late"],["successful","Successful"]]}/></section><section className="panel"><div className="panel-title"><h3>Department summary</h3></div><SimpleTable rows={departments} columns={[["department_name","Department"],["doctors","Doctors"],["attendance","Attendance"],["late","Late"]]}/></section></div></>;
}

function RoleRoutes({ role }) {
  return <Protected role={role}><Routes>
    <Route path="dashboard" element={role==="admin"?<AdminDashboard/>:<DoctorDashboard/>}/>
    {role==="admin"&&<><Route path="doctors" element={<ResourcePage type="doctors"/>}/><Route path="departments" element={<ResourcePage type="departments"/>}/><Route path="shift-types" element={<ResourcePage type="shift-types"/>}/><Route path="schedules" element={<ResourcePage type="schedules"/>}/><Route path="qr-attendance" element={<QRAttendanceAdmin/>}/><Route path="users" element={<ResourcePage type="users"/>}/><Route path="reports" element={<Reports/>}/><Route path="operations" element={<Operations/>}/></>}
    {role==="doctor"&&<Route path="schedules" element={<ScheduleDoctor/>}/>}
    <Route path="attendance" element={<AttendancePage doctor={role==="doctor"}/>}/><Route path="leave-requests" element={<LeavePage doctor={role==="doctor"}/>}/><Route path="notifications" element={<Notifications/>}/><Route path="profile" element={<Profile/>}/><Route path="*" element={<Navigate to={`/${role}/dashboard`} replace/>}/>
  </Routes></Protected>;
}

export default function App() {
  return <Routes><Route path="/login" element={<Login/>}/><Route path="/qr-attendance" element={<QRAttendanceFlow/>}/><Route path="/admin/*" element={<RoleRoutes role="admin"/>}/><Route path="/doctor/*" element={<RoleRoutes role="doctor"/>}/><Route path="*" element={<Navigate to="/login" replace/>}/></Routes>;
}
