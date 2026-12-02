INSERT INTO care_assignments(staff_id,patient_id)
SELECT n.id,p.id FROM users n CROSS JOIN patients p JOIN users u ON u.id=p.user_id
WHERE n.email='nurse@medicore.test' AND u.email='patient@medicore.test'
ON CONFLICT DO NOTHING;

INSERT INTO appointments(id,patient_id,provider_id,starts_at,ends_at,status)
SELECT '2bdc4604-bf0c-49af-95a8-bed13dd012df',p.id,d.id,date_trunc('day',now(),'UTC')-interval '2 days'+interval '4 hours',
       date_trunc('day',now(),'UTC')-interval '2 days'+interval '4 hours 20 minutes','completed'
FROM patients p JOIN users u ON p.user_id=u.id CROSS JOIN users d
WHERE u.email='patient@medicore.test' AND d.email='doctor@medicore.test'
ON CONFLICT (id) DO NOTHING;

INSERT INTO encounters(id,appointment_id,patient_id,summary,released,status)
SELECT '8ef51792-f8e7-412a-a35d-e546abd98560',a.id,a.patient_id,'Synthetic outpatient follow-up recorded.',true,'closed'
FROM appointments a WHERE a.id='2bdc4604-bf0c-49af-95a8-bed13dd012df'
ON CONFLICT (id) DO NOTHING;

INSERT INTO prescriptions(id,encounter_id,author_id,medication,instructions)
SELECT 'a169d24f-b7c9-4d26-bef9-8c7caf6446e7',e.id,d.id,'Synthetic demonstration medication','Training entry only.'
FROM encounters e CROSS JOIN users d
WHERE e.id='8ef51792-f8e7-412a-a35d-e546abd98560' AND d.email='doctor@medicore.test'
ON CONFLICT (id) DO NOTHING;

INSERT INTO lab_orders(id,encounter_id,patient_id,technician_id,test_code,status)
SELECT '84ac7bf6-8fc8-4b64-8ad8-37ad172a1582',e.id,e.patient_id,l.id,'SYN-A','validated'
FROM encounters e CROSS JOIN users l
WHERE e.id='8ef51792-f8e7-412a-a35d-e546abd98560' AND l.email='lab@medicore.test'
ON CONFLICT (id) DO NOTHING;

INSERT INTO lab_results(id,order_id,patient_id,value,unit)
SELECT '098c9430-cc8c-408c-8826-3075f4b2a64f',o.id,o.patient_id,13,'unit/A'
FROM lab_orders o WHERE o.id='84ac7bf6-8fc8-4b64-8ad8-37ad172a1582'
ON CONFLICT (id) DO NOTHING;

INSERT INTO invoices(id,patient_id,description,amount_cents)
SELECT 'f4adcf89-2090-4b8c-bdc3-6af6a1328416',p.id,'Synthetic outpatient encounter',7800
FROM patients p JOIN users u ON u.id=p.user_id WHERE u.email='patient@medicore.test'
ON CONFLICT (id) DO NOTHING;
