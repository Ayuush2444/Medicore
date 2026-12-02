BEGIN;
DO $$
DECLARE
    booking appointments%ROWTYPE;
    other_patient uuid;
    encounter uuid;
    ordering uuid;
BEGIN
    SELECT * INTO STRICT booking FROM appointments ORDER BY starts_at LIMIT 1;
    SELECT id INTO STRICT other_patient FROM patients WHERE id <> booking.patient_id LIMIT 1;
    INSERT INTO encounters(appointment_id,patient_id,summary)
      VALUES(booking.id,booking.patient_id,'Synthetic integrity drill')
      ON CONFLICT(appointment_id) DO UPDATE SET summary=encounters.summary RETURNING id INTO encounter;
    INSERT INTO lab_orders(encounter_id,patient_id,test_code)
      VALUES(encounter,booking.patient_id,'SYN-A') RETURNING id INTO ordering;
    BEGIN
        INSERT INTO lab_results(order_id,patient_id,value,unit) VALUES(ordering,other_patient,9,'unit/A');
        RAISE EXCEPTION 'Mismatched lab result entered';
    EXCEPTION WHEN foreign_key_violation THEN
        RAISE NOTICE 'Composite foreign key rejected the mismatched patient';
    END;
    INSERT INTO lab_results(order_id,patient_id,value,unit) VALUES(ordering,booking.patient_id,9,'unit/A');
END $$;
ROLLBACK;
