import test from 'node:test';import assert from 'node:assert/strict';
import {filterUsers} from '../src/multiuser/user-filter.js';
test('personal: activos por defecto, estados separados y búsqueda por nombre apellido o correo con acentos',()=>{
 const users=[{id:1,first_name:'José',last_name:'Pérez',email:'jp@example.test',active:true},{id:2,display_name:'Ana Gómez',email:'ana@example.test',active:false},{id:3,display_name:'Histórico',email:'old@example.test',active:false,deleted_at:'2026-12-13'}];
 assert.deepEqual(filterUsers(users).map(u=>u.id),[1]);assert.deepEqual(filterUsers(users,'jose perez').map(u=>u.id),[1]);assert.deepEqual(filterUsers(users,'jp@').map(u=>u.id),[1]);assert.deepEqual(filterUsers(users,'GOMEZ','inactive').map(u=>u.id),[2]);assert.deepEqual(filterUsers(users,'','deleted').map(u=>u.id),[3]);assert.equal(filterUsers(users,'','all').length,3);assert.equal(filterUsers(users,'<script>','all').length,0);
});
