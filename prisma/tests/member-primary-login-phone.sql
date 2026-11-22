-- Run with the maintenance connection. All fixtures and edits roll back.
BEGIN;
DO $$
DECLARE app_id uuid=gen_random_uuid(); account_id uuid=gen_random_uuid();
 conflict_id uuid=gen_random_uuid(); alias_owner uuid=gen_random_uuid();
 source_id uuid=gen_random_uuid(); linked_member uuid; linked_user uuid;
 gym uuid; first_qr uuid; source_phone text;
BEGIN
 -- Free fixture numbers must never overlap real accounts, contacts or aliases.
 IF EXISTS(SELECT 1 FROM zenith_app."User" WHERE "mobileNumber" IN ('+916000099901','+916000099902','+916000099903','+916000099904','+916000099905','+916000099906'))
 OR EXISTS(SELECT 1 FROM zenith_app."Member" WHERE "mobileNumber" IN ('+916000099901','+916000099902','+916000099903','+916000099904','+916000099905','+916000099906'))
 OR EXISTS(SELECT 1 FROM zenith_app."AppLoginAlias" WHERE "mobileNumber" IN ('+916000099901','+916000099902','+916000099903','+916000099904','+916000099905','+916000099906')) THEN
  RAISE EXCEPTION 'Phone-login test fixture number is already in use';
 END IF;
 INSERT INTO zenith_app."Member"(id,"admissionId","fullName","mobileNumber","updatedAt")
 VALUES(app_id,'PHONE-TEST-'||app_id::text,'Phone login test','+916000099901',now());
 INSERT INTO zenith_app."User"(id,"memberId","mobileNumber","pinHash",role,"updatedAt")
 VALUES(account_id,app_id,'+916000099901','unchanged-password-hash','MEMBER',now());
 SELECT "qrToken" INTO first_qr FROM zenith_app."Member" WHERE id=app_id;
 INSERT INTO zenith_app."AppLoginAlias"("mobileNumber","userId") VALUES('+916000099901',account_id),('+916000099903',account_id);

 UPDATE zenith_app."Member" SET "mobileNumber"='06000099902' WHERE id=app_id;
 IF NOT EXISTS(SELECT 1 FROM zenith_app."User" WHERE id=account_id AND "mobileNumber"='+916000099902' AND "pinHash"='unchanged-password-hash' AND "isActive" AND NOT "mustChangePassword") THEN
  RAISE EXCEPTION 'Direct contact correction did not preserve and move the login';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM zenith_app."Member" WHERE id=app_id AND "mobileNumber"='+916000099902' AND "qrToken"=first_qr) THEN
  RAISE EXCEPTION 'Normalized contact or QR preservation failed';
 END IF;
 IF EXISTS(SELECT 1 FROM zenith_app."AppLoginAlias" WHERE "userId"=account_id) THEN
  RAISE EXCEPTION 'Previous login aliases still work after correction';
 END IF;

 INSERT INTO zenith_app."User"(id,"mobileNumber","pinHash",role,"updatedAt")
 VALUES(conflict_id,'+916000099903','other-password','MEMBER',now()),(alias_owner,'+916000099904','staff-password','STAFF',now());
 BEGIN
  UPDATE zenith_app."Member" SET "mobileNumber"='+916000099903' WHERE id=app_id;
  RAISE EXCEPTION 'An existing signup was silently taken over';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 INSERT INTO zenith_app."AppLoginAlias"("mobileNumber","userId") VALUES('+916000099905',alias_owner);
 BEGIN
  UPDATE zenith_app."Member" SET "mobileNumber"='+916000099905' WHERE id=app_id;
  RAISE EXCEPTION 'Another account login alias was silently taken over';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 BEGIN
  UPDATE zenith_app."Member" SET "mobileNumber"=NULL WHERE id=app_id;
  RAISE EXCEPTION 'Clearing a login contact left a stale login';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 IF NOT EXISTS(SELECT 1 FROM zenith_app."Member" WHERE id=app_id AND "mobileNumber"='+916000099902')
 OR NOT EXISTS(SELECT 1 FROM zenith_app."User" WHERE id=account_id AND "mobileNumber"='+916000099902')
 OR NOT EXISTS(SELECT 1 FROM zenith_app."User" WHERE id=conflict_id AND "mobileNumber"='+916000099903' AND "isActive") THEN
  RAISE EXCEPTION 'Conflicting correction did not roll back both contact and login';
 END IF;

 -- Exercise the real management trigger chain, not just direct app edits.
 SELECT "gymId" INTO gym FROM zenith_app."ManagementSyncConfig" WHERE id=1;
 INSERT INTO public.members(id,gym_id,admission_id,full_name,phone)
 VALUES(source_id,gym,'PHONE-TEST-'||source_id::text,'Management phone test','6000099901');
 SELECT id INTO linked_member FROM zenith_app."Member" WHERE "managementMemberId"=source_id;
 SELECT id INTO linked_user FROM zenith_app."User" WHERE "memberId"=linked_member;
 IF linked_user IS NULL THEN RAISE EXCEPTION 'Management test login was not provisioned'; END IF;
 INSERT INTO zenith_app."AppLoginAlias"("mobileNumber","userId") VALUES('+916000099901',linked_user);
 UPDATE public.members SET phone='6000099906' WHERE id=source_id;
 IF NOT EXISTS(SELECT 1 FROM zenith_app."User" WHERE id=linked_user AND "mobileNumber"='+916000099906')
 OR EXISTS(SELECT 1 FROM zenith_app."AppLoginAlias" WHERE "userId"=linked_user) THEN
  RAISE EXCEPTION 'Management correction did not move the login and revoke its old alias';
 END IF;
 BEGIN
  UPDATE public.members SET phone='6000099903' WHERE id=source_id;
  RAISE EXCEPTION 'Management accepted a conflicting signup number';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 SELECT phone INTO source_phone FROM public.members WHERE id=source_id;
 IF source_phone<>'6000099906' THEN RAISE EXCEPTION 'Conflicting management edit did not roll back'; END IF;
 -- App-originated edits must still synchronize the management record too.
 UPDATE zenith_app."Member" SET "mobileNumber"='+916000099901' WHERE id=linked_member;
 IF NOT EXISTS(SELECT 1 FROM public.members WHERE id=source_id AND phone='6000099901')
 OR NOT EXISTS(SELECT 1 FROM zenith_app."User" WHERE id=linked_user AND "mobileNumber"='+916000099901') THEN
  RAISE EXCEPTION 'App correction did not update management and login together';
 END IF;
 RAISE NOTICE 'PASS: new primary login, old aliases revoked, password/QR preserved, direct/management/app sync, invalid contacts and account conflicts';
END $$;
ROLLBACK;
