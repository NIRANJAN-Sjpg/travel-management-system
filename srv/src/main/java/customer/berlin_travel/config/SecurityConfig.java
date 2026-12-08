package customer.berlin_travel.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class SecurityConfig {

    @Bean
    @Order(0)
    public SecurityFilterChain frontendSecurityFilterChain(
            HttpSecurity http) throws Exception {

        http
            .securityMatcher(
                "/",
                "/index.html",
                "/travel-ui/**",
                "/resources/**",
                "/test-resources/**",
                "/favicon.ico"
            )
            .authorizeHttpRequests(authorize ->
                authorize.anyRequest().permitAll()
            );

        return http.build();
    }
}
