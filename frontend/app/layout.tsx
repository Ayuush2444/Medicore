import type { Metadata } from 'next';
import './styles.css';
export const metadata: Metadata = { title:'MediCore | Hospital Operations',description:'Hospital, Appointment & Patient Care Management Platform' };
export default function Layout({children}:{children:React.ReactNode}) {
  return <html lang="en"><body>{children}</body></html>;
}
