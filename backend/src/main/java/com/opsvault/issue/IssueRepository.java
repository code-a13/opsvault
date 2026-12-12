package com.opsvault.issue;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface IssueRepository extends JpaRepository<IssueEntity, Long> {
    List<IssueEntity> findByModuleIdOrderByIssueDateDescIdDesc(Long moduleId);

    @Query("""
           SELECT i FROM IssueEntity i JOIN FETCH i.module
           WHERE LOWER(i.issueName) LIKE LOWER(CONCAT('%', :q, '%'))
              OR LOWER(i.accountName) LIKE LOWER(CONCAT('%', :q, '%'))
           ORDER BY i.updatedAt DESC
           """)
    List<IssueEntity> searchAllModules(@Param("q") String q);
}