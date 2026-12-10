INSERT INTO trains(train_number , name , source_station , destination_station) VALUES
('12951' , 'Mumbai Rajdhani' , 'Mumbai Central' , 'New Delhi'),
('12953', 'August Kranti', 'Mumbai Central', 'New Delhi'),  
('12952', 'Mumbai Rajdhani', 'New Delhi', 'Mumbai Central'),
('12002', 'Bhopal Shatabdi', 'New Delhi', 'Bhopal');


INSERT INTO runs(train_id , run_date , total_seats) VALUES
((SELECT id from trains where train_number = '12951'), CURRENT_DATE + 1 , 50),
((SELECT id FROM trains WHERE train_number = '12951'), CURRENT_DATE + 2, 50),
((SELECT id FROM trains WHERE train_number = '12953'), CURRENT_DATE + 1, 40),
((SELECT id FROM trains WHERE train_number = '12952'), CURRENT_DATE + 3, 50),
((SELECT id FROM trains WHERE train_number = '12002'), CURRENT_DATE + 1, 3),   
((SELECT id FROM trains WHERE train_number = '12002'), CURRENT_DATE + 2, 3);