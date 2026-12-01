import assert from 'node:assert/strict'
import test from 'node:test'
import { products,categories,brands,banners,coupons } from '../src/catalog.ts'
import { categoryIds,discountOf,lineKey,priceOf,safeLink,searchMatch } from '../src/model.ts'

test('demo catalog has the requested inventory and unique identifiers',()=>{
 assert.ok(products.length>=30);assert.ok(categories.length>=10)
 assert.equal(brands.length,5);assert.equal(banners.length,5);assert.equal(coupons.length,5)
 for(const field of ['id','slug','sku'])assert.equal(new Set(products.map(p=>p[field])).size,products.length)
 for(const p of products){assert.ok(priceOf(p)>0);assert.ok(discountOf(p)>=0);assert.ok(categories.some(c=>c.id===p.category_id))}
})
test('search matches SKU, category, brand, tags and names',()=>{
 const product=products[0]
 for(const q of [product.sku,'honey Meghna','wild Sundarban','Pantry'])assert.ok(searchMatch(product,q,categories,brands))
 assert.ok(!searchMatch(product,'white rice',categories,brands))
})
test('category descendants and cart variant keys are distinct',()=>{
 const roots=[{id:'a',name:'A',slug:'a',sort_order:0},{id:'b',name:'B',slug:'b',sort_order:0,parent_id:'a'},{id:'c',name:'C',slug:'c',sort_order:0,parent_id:'b'}]
 assert.deepEqual([...categoryIds(roots,'a')],['a','b','c'])
 assert.notEqual(lineKey({product_id:'1',variant_id:'a'}),lineKey({product_id:'1',variant_id:'b'}))
})
test('navigation destinations stay within the store',()=>{
 for(const bad of ['https://example.com','//example.com','/\\example.com','javascript:alert(1)'])assert.equal(safeLink(bad),'/shop')
 assert.equal(safeLink('/shop?category=1'),'/shop?category=1')
})

