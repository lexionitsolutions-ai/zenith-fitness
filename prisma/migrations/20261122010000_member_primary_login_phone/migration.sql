-- Contact corrections must change the login in the same transaction, including
-- corrections made directly in management or in the app Member table.
CREATE FUNCTION zenith_app.member_primary_login_phone() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE account_id uuid; mobile text;
BEGIN
 mobile=regexp_replace(coalesce(new."mobileNumber",''),'[^0-9]','','g');
 IF length(mobile)=11 AND left(mobile,1)='0' THEN mobile=substr(mobile,2); END IF;
 IF length(mobile)=12 AND left(mobile,2)='91' THEN mobile=substr(mobile,3); END IF;
 IF mobile ~ '^[6-9][0-9]{9}$' THEN mobile='+91'||mobile; ELSE mobile=NULL; END IF;

 SELECT id INTO account_id FROM zenith_app."User"
 WHERE "memberId"=new.id AND role='MEMBER' FOR UPDATE;
 IF account_id IS NULL THEN RETURN new; END IF;
 IF mobile IS NULL THEN
  RAISE EXCEPTION USING ERRCODE='23514',
   MESSAGE='A member with a login must have a valid Indian mobile number.';
 END IF;

 -- Never silently leave the previous number active, or take another account's
 -- number. The original contact edit rolls back too if there is a conflict.
 IF EXISTS(SELECT 1 FROM zenith_app."User" WHERE "mobileNumber"=mobile AND id<>account_id)
 OR EXISTS(SELECT 1 FROM zenith_app."AppLoginAlias" WHERE "mobileNumber"=mobile AND "userId"<>account_id) THEN
  RAISE EXCEPTION USING ERRCODE='23505',
   MESSAGE='This mobile number belongs to another account. Resolve that account before changing the member mobile number.';
 END IF;

 UPDATE zenith_app."User" SET "mobileNumber"=mobile,"updatedAt"=now()
 WHERE id=account_id;
 DELETE FROM zenith_app."AppLoginAlias" WHERE "userId"=account_id AND "mobileNumber"<>mobile;
 new."mobileNumber"=mobile;
 RETURN new;
END $$;

CREATE TRIGGER zenith_member_primary_login_phone
BEFORE UPDATE OF "mobileNumber" ON zenith_app."Member"
FOR EACH ROW WHEN(old."mobileNumber" IS DISTINCT FROM new."mobileNumber")
EXECUTE FUNCTION zenith_app.member_primary_login_phone();

-- Only the table trigger may invoke this privileged function.
REVOKE ALL ON FUNCTION zenith_app.member_primary_login_phone() FROM PUBLIC;
DO $$ DECLARE role_name text; BEGIN
 FOR role_name IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated') LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION zenith_app.member_primary_login_phone() FROM %I',role_name);
 END LOOP;
END $$;
