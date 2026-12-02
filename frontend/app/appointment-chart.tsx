'use client';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export function AppointmentChart({statuses}:{statuses:string[]}) {
  const counts = new Map<string,number>();
  for (const status of statuses) counts.set(status,(counts.get(status)??0)+1);
  const data = Array.from(counts,([status,count])=>({status:status.replaceAll('_',' '),count}));
  if (!data.length) return null;
  return <section className="panel" aria-label="Appointment status chart">
    <h2>Appointment status on this page</h2>
    <ResponsiveContainer width="100%" height={170}>
      <BarChart data={data} accessibilityLayer margin={{left:0,right:16,top:8,bottom:0}}>
        <CartesianGrid vertical={false} stroke="#d9e4e8"/>
        <XAxis dataKey="status" tick={{fill:'#536975',fontSize:12}}/>
        <YAxis allowDecimals={false} width={35}/>
        <Tooltip/>
        <Bar dataKey="count" name="Appointments" fill="#126c62" radius={[4,4,0,0]} maxBarSize={80} isAnimationActive={false}/>
      </BarChart>
    </ResponsiveContainer>
  </section>;
}
