INSERT INTO users (full_name,email,password_hash,role) VALUES
('Hospital Administrator','admin@hospital.com',crypt('admin123',gen_salt('bf')),'admin');

INSERT INTO departments (department_name,description) VALUES
('Cardiology','Heart and cardiovascular care'),
('Emergency Medicine','Urgent and emergency treatment'),
('Neurology','Brain and nervous system care'),
('Pediatrics','Healthcare for children'),
('Radiology','Medical imaging and diagnostics');

INSERT INTO shift_types (shift_name,start_time,end_time,description) VALUES
('Morning Shift','08:00','16:00','Standard daytime coverage'),
('Evening Shift','16:00','00:00','Evening hospital coverage'),
('Night Shift','00:00','08:00','Overnight hospital coverage');

WITH new_users AS (
  INSERT INTO users (full_name,email,password_hash,role)
  SELECT 'Dr. ' || name, email, crypt(password,gen_salt('bf')),'doctor'::user_role
  FROM (VALUES
    ('Ananda Suriya','doctor@hospital.com','doctor123'),
    ('Maya Chen','maya@hospital.com','doctor123'),
    ('Noah Williams','noah@hospital.com','doctor123'),
    ('Emma Garcia','emma@hospital.com','doctor123'),
    ('Liam Patel','liam@hospital.com','doctor123'),
    ('Sophia Kim','sophia@hospital.com','doctor123'),
    ('Ethan Brown','ethan@hospital.com','doctor123'),
    ('Olivia Wilson','olivia@hospital.com','doctor123'),
    ('Lucas Martin','lucas@hospital.com','doctor123'),
    ('Ava Taylor','ava@hospital.com','doctor123')
  ) AS v(name,email,password)
  RETURNING id,email
)
INSERT INTO doctors (user_id,department_id,doctor_code,specialization,phone,gender,address,date_of_birth)
SELECT nu.id,((ROW_NUMBER() OVER())-1)%5+1,'DOC-' || LPAD((ROW_NUMBER() OVER())::text,3,'0'),
  (ARRAY['Cardiologist','Emergency Physician','Neurologist','Pediatrician','Radiologist'])[((ROW_NUMBER() OVER())-1)%5+1],
  '+66 8' || LPAD((ROW_NUMBER() OVER())::text,8,'0'),
  CASE WHEN ROW_NUMBER() OVER()%2=0 THEN 'Female' ELSE 'Male' END,'Bangkok, Thailand','1985-01-01'
FROM new_users nu;

INSERT INTO shift_schedules (doctor_id,shift_type_id,schedule_date,status)
SELECT d.id,((d.id-1)%3)+1,CURRENT_DATE + offs,'scheduled'
FROM doctors d CROSS JOIN generate_series(-5,7) offs
WHERE (d.id + offs)%3=0;

INSERT INTO shift_schedules (doctor_id,shift_type_id,schedule_date,status)
SELECT d.id,1,CURRENT_DATE,'scheduled'
FROM doctors d JOIN users u ON u.id=d.user_id
WHERE u.email='doctor@hospital.com'
ON CONFLICT DO NOTHING;

INSERT INTO attendance (doctor_id,shift_schedule_id,check_in_time,check_out_time,attendance_date,status,punctuality_status,work_status,remarks)
SELECT ss.doctor_id,ss.id,ss.schedule_date + st.start_time + INTERVAL '5 minutes',
  ss.schedule_date + st.start_time + INTERVAL '8 hours',ss.schedule_date,'present','on_time','completed','Seed attendance record'
FROM shift_schedules ss JOIN shift_types st ON st.id=ss.shift_type_id
WHERE ss.schedule_date < CURRENT_DATE AND ss.id%2=0;

UPDATE shift_schedules SET status='completed'
WHERE id IN (SELECT shift_schedule_id FROM attendance);

INSERT INTO leave_requests (doctor_id,leave_type,start_date,end_date,reason,status)
SELECT id,'Annual Leave',CURRENT_DATE+10,CURRENT_DATE+12,'Family commitment','pending' FROM doctors WHERE id<=3;

INSERT INTO notifications (user_id,title,message)
SELECT user_id,'Welcome to MedShift','Your hospital attendance account is ready.' FROM doctors;
