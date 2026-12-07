import Foundation
@_exported import CoreGraphics
public let kSecClass = "class", kSecClassGenericPassword = "genp", kSecAttrService = "svce", kSecAttrAccount = "acct", kSecValueData = "v_Data", kSecAttrAccessible = "pdmn"
public let kSecAttrAccessibleWhenUnlockedThisDeviceOnly = "aku", kSecReturnData = "r_Data", kSecMatchLimit = "m_Limit", kSecMatchLimitOne = "m_LimitOne"
public let kCFBooleanTrue: Bool = true
public typealias OSStatus = Int32
public let errSecSuccess: OSStatus = 0, errSecItemNotFound: OSStatus = -25300
public func SecItemAdd(_ a: CFDictionary, _ r: UnsafeMutablePointer<CFTypeRef?>?) -> OSStatus { 0 }
public func SecItemDelete(_ q: CFDictionary) -> OSStatus { 0 }
public func SecItemCopyMatching(_ q: CFDictionary, _ r: UnsafeMutablePointer<CFTypeRef?>?) -> OSStatus { 0 }
// ab Version 2.1 (Widget-Daten im gemeinsamen Schlüsselbund)
public let kSecAttrAccessGroup = "agrp", kSecReturnAttributes = "r_Attributes", kSecAttrAccessibleAfterFirstUnlock = "ck"
public func SecItemUpdate(_ q: CFDictionary, _ a: CFDictionary) -> OSStatus { 0 }
