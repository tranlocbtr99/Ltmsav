import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const release = JSON.parse(fs.readFileSync('release.json'));
const config = JSON.parse(fs.readFileSync('mobile/capacitor.config.json'));
if(config.appId !== release.applicationId || config.server?.url || config.server?.hostname || config.server?.androidScheme) {
  throw Error('Do not change application ID or persisted WebView origin');
}
if(!Number.isSafeInteger(release.versionCode) || release.versionCode <= release.previousVersionCode) throw Error('versionCode must increase');
fs.rmSync('mobile/dist', {recursive:true,force:true});
fs.cpSync('dist','mobile/dist',{recursive:true});
execFileSync('npx',['--no-install','cap',fs.existsSync('mobile/android')?'sync':'add','android'],{cwd:'mobile',stdio:'inherit'});
const app='mobile/android/app';
let gradle=fs.readFileSync(`${app}/build.gradle`,'utf8');
gradle=gradle.replace(/versionCode \d+/,`versionCode ${release.versionCode}`).replace(/versionName "[^"]+"/,`versionName "${release.versionName}"`);
if(!gradle.includes('androidx.biometric:biometric')) gradle=gradle.replace('dependencies {','dependencies {\n    implementation "androidx.biometric:biometric:1.1.0"');
if(!gradle.includes('play-services-auth')) gradle=gradle.replace('dependencies {','dependencies {\n    implementation "com.google.android.gms:play-services-auth:21.3.0"');
fs.writeFileSync(`${app}/build.gradle`,gradle);
const java=`${app}/src/main/java/com/ltmsav/app`;
fs.mkdirSync(java,{recursive:true});
for(const file of fs.readdirSync('mobile/custom_android')) if(file.endsWith('.java')) fs.copyFileSync(path.join('mobile/custom_android',file),path.join(java,file));
const manifest=`${app}/src/main/AndroidManifest.xml`;
let xml=fs.readFileSync(manifest,'utf8');

// Inject required permissions safely regardless of indentation
const requiredPermissions = [
  'android.permission.USE_BIOMETRIC',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.REQUEST_INSTALL_PACKAGES',
];
for (const perm of requiredPermissions) {
  if (!xml.includes(perm)) {
    xml = xml.replace(/<application\b/, `<uses-permission android:name="${perm}" />\n    <application`);
  }
}

// Inject BankNotificationListenerService and ReminderReceiver before closing </application>
const servicesToInject = [];
if (!xml.includes('BankNotificationListenerService')) {
  servicesToInject.push(`        <service
            android:name=".BankNotificationListenerService"
            android:label="LTMsav Bank Alert Reader"
            android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE"
            android:exported="true">
            <intent-filter>
                <action android:name="android.service.notification.NotificationListenerService" />
            </intent-filter>
        </service>`);
}
if (!xml.includes('ReminderReceiver')) {
  servicesToInject.push(`        <receiver
            android:name=".ReminderReceiver"
            android:exported="false" />`);
}
if (servicesToInject.length > 0) {
  if (!/<\/application>/.test(xml)) throw Error('Missing </application> in AndroidManifest.xml');
  xml = xml.replace(/<\/application>/, `${servicesToInject.join('\n')}\n    </application>`);
}

// Inject ACTION_SEND image/* intent-filter into MainActivity for receipt scanning
if (!xml.includes('android.intent.action.SEND')) {
  const sendFilter = `            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="image/*" />
            </intent-filter>
        </activity>`;
  xml = xml.replace(/(<activity[^>]*MainActivity[\s\S]*?)<\/activity>/, `$1${sendFilter}`);
}

fs.writeFileSync(manifest,xml);
// Ensure FileProvider file_paths.xml allows serving cached OTA APKs
const xmlDir = `${app}/src/main/res/xml`;
const filePathsXml = `${xmlDir}/file_paths.xml`;
fs.mkdirSync(xmlDir, { recursive: true });
if (fs.existsSync(filePathsXml)) {
  let fp = fs.readFileSync(filePathsXml, 'utf8');
  if (!fp.includes('ltmsav_ota')) {
    fp = fp.replace(/<\/paths>/, '    <cache-path name="ltmsav_ota" path="ota/" />\n</paths>');
    fs.writeFileSync(filePathsXml, fp);
  }
} else {
  fs.writeFileSync(
    filePathsXml,
    `<?xml version="1.0" encoding="utf-8"?>\n<paths xmlns:android="http://schemas.android.com/apk/res/android">\n    <external-path name="my_images" path="." />\n    <cache-path name="my_cache_images" path="." />\n    <cache-path name="ltmsav_ota" path="ota/" />\n</paths>\n`
  );
}
if(fs.existsSync('google-services.json')) {
  fs.copyFileSync('google-services.json', `${app}/google-services.json`);
}
// Generate launcher icons from the one versioned source after platform creation.
execFileSync('python3',['scripts/update_logo.py','assets/logo-source.png'],{stdio:'inherit'});
