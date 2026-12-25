-- 관리자 승인 없이 가입하면 바로 이용한다. 이미 승인을 기다리던 사람도 함께 들어오게 한다. 차단된 사람은 그대로 둔다
alter table users alter column status set default 'approved';
update users set status = 'approved' where status = 'pending';
