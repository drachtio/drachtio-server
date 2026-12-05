#pragma once

#include <string>

namespace drachtio {

/* strip one matching pair of brackets from an IPv6 host */
inline std::string bareHost(const std::string& host) {
    if (host.size() >= 2 && host.front() == '[' && host.back() == ']') {
        return host.substr(1, host.size() - 2);
    }
    return host;
}

/* host:port, bracketing the host when it is IPv6 */
inline std::string formatHostPort(const std::string& host, const std::string& port) {
    if (host.find(':') != std::string::npos && (host.empty() || host.front() != '[')) {
        return "[" + host + "]:" + port;
    }
    return host + ":" + port;
}

/* SIP route uri to a host:port */
inline std::string natRouteUri(const std::string& scheme, const std::string& address, const std::string& port) {
    return scheme + ":" + formatHostPort(address, port);
}

}
