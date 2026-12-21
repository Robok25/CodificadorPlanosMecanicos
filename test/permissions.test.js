import test from 'node:test';
import assert from 'node:assert/strict';
import {isAdmin,canEdit,validateRecord} from '../permissions.js';
test('ingeniero solo edita sus registros activos',()=>{
 const u={email:'a@example.com',role:'engineer',active:true};
 assert.equal(canEdit(u,{owner:u.email}),true);
 assert.equal(canEdit(u,{owner:'b@example.com'}),false);
 assert.equal(canEdit({...u,active:false},{owner:u.email}),false);
});
test('administrador activo puede editar cualquier registro',()=>{
 const u={role:'admin',active:true};assert.equal(isAdmin(u),true);assert.equal(canEdit(u,{owner:'otro'}),true);
});
test('valida campos y proceso',()=>{
 const r={pc:'PC1',piece:'P1',drawing:'D1',description:'Soporte',process:'A',revision:'0',revisionDate:'2026-12-21',statusDate:''};
 assert.equal(validateRecord(r),null);assert.ok(validateRecord({...r,process:'D'}));assert.ok(validateRecord({...r,pc:''}));
});
