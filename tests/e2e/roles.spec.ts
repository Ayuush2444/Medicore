import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';

mkdirSync('evidence/screenshots',{recursive:true});
const workspaces:Record<string,string>={
  patient:'Appointments',receptionist:'Appointments',doctor:'Appointments',nurse:'Appointments',
  lab:'Lab orders',billing:'Invoices',admin:'Appointments',
};
for(const [role,heading] of Object.entries(workspaces)){
  test(role+' reaches an authorized workspace',async({page})=>{
    await page.goto('/');
    await page.getByLabel('Email address').fill(role+'@medicore.test');
    await page.getByLabel('Password',{exact:true}).fill(process.env.DEMO_PASSWORD!);
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible();
    await expect(page.getByText('Loading records…')).toHaveCount(0);
    await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
    await page.screenshot({path:'evidence/screenshots/'+role+'.png',fullPage:true});
    if(role==='patient'){
      await page.getByRole('button',{name:'Request appointment',exact:true}).click();
      await expect(page.getByLabel('Duration in minutes')).toBeVisible();
      await page.screenshot({path:'evidence/screenshots/patient-booking.png',fullPage:true});
      await page.getByRole('combobox',{name:'Provider',exact:true}).selectOption({index:1});
      await page.getByLabel(/Start time/).fill('2000-01-01T09:00');
      await page.getByRole('button',{name:'Submit request'}).click();
      await expect(page.getByText('Select a future time')).toBeVisible();
      await page.screenshot({path:'evidence/screenshots/booking-validation.png',fullPage:true});
      await page.getByRole('button',{name:'Close',exact:true}).click();
      await page.setViewportSize({width:390,height:844});
      await expect(page.getByRole('navigation',{name:'Workspace'})).toBeVisible();
      await page.screenshot({path:'evidence/screenshots/patient-mobile.png',fullPage:true});
    }
  });
}

test('Swagger renders the versioned API surface',async({page})=>{
  await page.goto('/api/v1/docs/index.html');
  await expect(page.getByRole('heading',{name:'MediCore Hospital API'})).toBeVisible();
  await page.screenshot({path:'evidence/screenshots/swagger.png'});
});
test('protected API returns a safe unauthenticated response',async({page})=>{
  const response=await page.goto('/api/v1/appointments');
  expect(response?.status()).toBe(401);
  await expect(page.locator('body')).toContainText('Sign in required');
  await page.screenshot({path:'evidence/screenshots/unauthenticated.png'});
});